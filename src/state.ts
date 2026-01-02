/**
 * StateManager module for tracking current state during the day
 */

import * as os from "node:os";
import * as path from "node:path";
import * as vscode from "vscode";
import { parseDayPlan } from "./parser";
import type { Anchor, DayPlan, Task, TimeOfDay } from "./types";

/**
 * Pace status indicating how the day is progressing
 */
export type PaceStatus = "on-track" | "tight" | "behind";

/**
 * Current state of the day, updated in real-time
 */
export interface CurrentState {
	dayPlan: DayPlan | null;
	currentTask: Task | null;
	nextAnchor: Anchor | null;
	minutesUntilAnchor: number;
	paceStatus: PaceStatus;
	paceBufferMinutes: number;
	taskElapsedMinutes: number;
}

/**
 * StateManager tracks the current state during the day
 * - Loads and parses ~/.morning-ritual/today.md
 * - Watches the file for changes
 * - Tracks current task and elapsed time
 * - Calculates pace (on-track / tight / behind)
 * - Emits state change events for UI updates
 */
export class StateManager implements vscode.Disposable {
	private readonly _onStateChange = new vscode.EventEmitter<CurrentState>();
	public readonly onStateChange = this._onStateChange.event;

	private state: CurrentState;
	private fileWatcher: vscode.FileSystemWatcher | null = null;
	private updateInterval: NodeJS.Timeout | null = null;
	private taskStartTime: Date | null = null;
	private currentTaskId: string | null = null;
	private readonly todayFilePath: string;
	private readonly disposables: vscode.Disposable[] = [];

	constructor() {
		const dataPath = this.getDataPath();
		this.todayFilePath = path.join(dataPath, "today.md");

		this.state = this.createEmptyState();
		this.disposables.push(this._onStateChange);
	}

	/**
	 * Get the data path, expanding ~ to home directory
	 */
	private getDataPath(): string {
		const config = vscode.workspace.getConfiguration("morningRitual");
		const configPath = config.get<string>("dataPath", "~/.morning-ritual");
		if (configPath.startsWith("~")) {
			return path.join(os.homedir(), configPath.slice(1));
		}
		return configPath;
	}

	/**
	 * Create an empty initial state
	 */
	private createEmptyState(): CurrentState {
		return {
			dayPlan: null,
			currentTask: null,
			nextAnchor: null,
			minutesUntilAnchor: 0,
			paceStatus: "on-track",
			paceBufferMinutes: 0,
			taskElapsedMinutes: 0,
		};
	}

	/**
	 * Initialize the state manager
	 * - Load the initial state from today.md
	 * - Set up file watcher
	 * - Start the update interval
	 */
	public async initialize(): Promise<void> {
		// Load initial state
		await this.loadState();

		// Set up file watcher
		this.setupFileWatcher();

		// Update state every minute for timing updates
		this.updateInterval = setInterval(() => {
			this.updateTimingState();
		}, 60000);
	}

	/**
	 * Set up the file system watcher for today.md
	 */
	private setupFileWatcher(): void {
		const fileUri = vscode.Uri.file(this.todayFilePath);
		const pattern = new vscode.RelativePattern(
			vscode.Uri.file(path.dirname(this.todayFilePath)),
			path.basename(this.todayFilePath),
		);

		this.fileWatcher = vscode.workspace.createFileSystemWatcher(pattern);

		this.fileWatcher.onDidChange(async () => {
			await this.loadState();
		});

		this.fileWatcher.onDidCreate(async () => {
			await this.loadState();
		});

		this.fileWatcher.onDidDelete(() => {
			this.state = this.createEmptyState();
			this._onStateChange.fire(this.state);
		});

		this.disposables.push(this.fileWatcher);
	}

	/**
	 * Load state from the today.md file
	 */
	public async loadState(): Promise<void> {
		try {
			const fileUri = vscode.Uri.file(this.todayFilePath);
			const content = await vscode.workspace.fs.readFile(fileUri);
			const contentStr = Buffer.from(content).toString("utf-8");

			const dayPlan = parseDayPlan(contentStr);
			this.state.dayPlan = dayPlan;

			// Update derived state
			this.updateDerivedState();
			this._onStateChange.fire(this.state);
		} catch (error) {
			// File doesn't exist or can't be read
			this.state = this.createEmptyState();
			this._onStateChange.fire(this.state);
		}
	}

	/**
	 * Update derived state (current task, next anchor, pace)
	 */
	private updateDerivedState(): void {
		if (!this.state.dayPlan) {
			return;
		}

		const now = new Date();
		const currentTime = this.dateToTimeOfDay(now);

		// Find current task (first incomplete task that should be active)
		this.state.currentTask = this.findCurrentTask();

		// Update task elapsed time
		if (this.state.currentTask) {
			if (this.currentTaskId !== this.state.currentTask.id) {
				// New task started
				this.currentTaskId = this.state.currentTask.id;
				this.taskStartTime = now;
			}
			if (this.taskStartTime) {
				const elapsed = now.getTime() - this.taskStartTime.getTime();
				this.state.taskElapsedMinutes = Math.floor(elapsed / 60000);
			}
		} else {
			this.currentTaskId = null;
			this.taskStartTime = null;
			this.state.taskElapsedMinutes = 0;
		}

		// Find next anchor
		this.state.nextAnchor = this.findNextAnchor(currentTime);

		// Calculate minutes until next anchor
		if (this.state.nextAnchor) {
			this.state.minutesUntilAnchor = this.minutesBetween(
				currentTime,
				this.state.nextAnchor.timeRange.start,
			);
		} else {
			this.state.minutesUntilAnchor = 0;
		}

		// Calculate pace
		const paceResult = this.calculatePace(currentTime);
		this.state.paceStatus = paceResult.status;
		this.state.paceBufferMinutes = paceResult.bufferMinutes;
	}

	/**
	 * Update timing-related state (called every minute)
	 */
	private updateTimingState(): void {
		if (!this.state.dayPlan) {
			return;
		}

		const now = new Date();

		// Update task elapsed time
		if (this.taskStartTime && this.state.currentTask) {
			const elapsed = now.getTime() - this.taskStartTime.getTime();
			this.state.taskElapsedMinutes = Math.floor(elapsed / 60000);
		}

		// Recalculate derived state (next anchor, pace)
		this.updateDerivedState();
		this._onStateChange.fire(this.state);
	}

	/**
	 * Find the current task (first incomplete task)
	 */
	private findCurrentTask(): Task | null {
		if (!this.state.dayPlan) {
			return null;
		}

		const now = new Date();
		const currentTime = this.dateToTimeOfDay(now);

		// Find the first incomplete task
		// Prioritize tasks with scheduled times that are now or in the past
		const incompleteTasks = this.state.dayPlan.tasks.filter(
			(t) => !t.completed,
		);

		// First, check for scheduled tasks whose time has come
		for (const task of incompleteTasks) {
			if (task.scheduledTime) {
				const taskMinutes =
					task.scheduledTime.hour * 60 + task.scheduledTime.minute;
				const currentMinutes = currentTime.hour * 60 + currentTime.minute;
				if (taskMinutes <= currentMinutes) {
					return task;
				}
			}
		}

		// Otherwise, return the first incomplete task
		return incompleteTasks[0] ?? null;
	}

	/**
	 * Find the next upcoming anchor
	 */
	private findNextAnchor(currentTime: TimeOfDay): Anchor | null {
		if (!this.state.dayPlan) {
			return null;
		}

		const currentMinutes = currentTime.hour * 60 + currentTime.minute;

		// Find anchors that start after the current time
		const upcomingAnchors = this.state.dayPlan.anchors
			.filter((a) => {
				const anchorMinutes =
					a.timeRange.start.hour * 60 + a.timeRange.start.minute;
				return anchorMinutes > currentMinutes;
			})
			.sort((a, b) => {
				const aMinutes = a.timeRange.start.hour * 60 + a.timeRange.start.minute;
				const bMinutes = b.timeRange.start.hour * 60 + b.timeRange.start.minute;
				return aMinutes - bMinutes;
			});

		return upcomingAnchors[0] ?? null;
	}

	/**
	 * Calculate minutes between two times
	 */
	private minutesBetween(from: TimeOfDay, to: TimeOfDay): number {
		const fromMinutes = from.hour * 60 + from.minute;
		const toMinutes = to.hour * 60 + to.minute;
		return Math.max(0, toMinutes - fromMinutes);
	}

	/**
	 * Convert a Date to TimeOfDay
	 */
	private dateToTimeOfDay(date: Date): TimeOfDay {
		return {
			hour: date.getHours(),
			minute: date.getMinutes(),
		};
	}

	/**
	 * Calculate pace status based on remaining tasks vs available time
	 */
	private calculatePace(currentTime: TimeOfDay): {
		status: PaceStatus;
		bufferMinutes: number;
	} {
		if (!this.state.dayPlan) {
			return { status: "on-track", bufferMinutes: 0 };
		}

		// Sum remaining task estimates
		const remainingTaskMinutes = this.state.dayPlan.tasks
			.filter((t) => !t.completed)
			.reduce((sum, t) => sum + (t.estimate?.totalMinutes ?? 30), 0);

		// Calculate available time (gaps between anchors until 6pm)
		const availableMinutes = this.calculateAvailableTime(currentTime);

		// Calculate buffer
		const bufferMinutes = availableMinutes - remainingTaskMinutes;

		// Determine pace status
		let status: PaceStatus;
		if (bufferMinutes >= 0) {
			status = "on-track";
		} else if (bufferMinutes >= -30) {
			status = "tight";
		} else {
			status = "behind";
		}

		return { status, bufferMinutes };
	}

	/**
	 * Calculate available work time from now until 6pm
	 * (excluding anchor blocks)
	 */
	private calculateAvailableTime(currentTime: TimeOfDay): number {
		if (!this.state.dayPlan) {
			return 0;
		}

		const endOfDay: TimeOfDay = { hour: 18, minute: 0 }; // 6pm
		const currentMinutes = currentTime.hour * 60 + currentTime.minute;
		const endMinutes = endOfDay.hour * 60 + endOfDay.minute;

		// If past 6pm, no available time
		if (currentMinutes >= endMinutes) {
			return 0;
		}

		// Start with total time until 6pm
		let availableMinutes = endMinutes - currentMinutes;

		// Subtract time for anchors that fall within the remaining time
		for (const anchor of this.state.dayPlan.anchors) {
			const anchorStart =
				anchor.timeRange.start.hour * 60 + anchor.timeRange.start.minute;
			const anchorEnd =
				anchor.timeRange.end.hour * 60 + anchor.timeRange.end.minute;

			// Only consider anchors that start after now and before 6pm
			if (anchorStart >= currentMinutes && anchorStart < endMinutes) {
				const effectiveEnd = Math.min(anchorEnd, endMinutes);
				const effectiveStart = Math.max(anchorStart, currentMinutes);
				availableMinutes -= effectiveEnd - effectiveStart;
			}
		}

		return Math.max(0, availableMinutes);
	}

	/**
	 * Mark a task as done and update the file
	 */
	public async markTaskDone(taskId: string): Promise<void> {
		if (!this.state.dayPlan) {
			return;
		}

		const task = this.state.dayPlan.tasks.find((t) => t.id === taskId);
		if (!task || task.completed) {
			return;
		}

		try {
			const fileUri = vscode.Uri.file(this.todayFilePath);
			const content = await vscode.workspace.fs.readFile(fileUri);
			let contentStr = Buffer.from(content).toString("utf-8");

			// Calculate actual time if this is the current task
			let actualMinutes = 0;
			if (taskId === this.currentTaskId && this.taskStartTime) {
				const elapsed = Date.now() - this.taskStartTime.getTime();
				actualMinutes = Math.round(elapsed / 60000);
			}

			// Update the task line in the file
			contentStr = this.updateTaskLineInContent(
				contentStr,
				task,
				actualMinutes,
			);

			// Update metrics section
			contentStr = this.updateMetricsInContent(contentStr);

			// Write back to file
			await vscode.workspace.fs.writeFile(
				fileUri,
				Buffer.from(contentStr, "utf-8"),
			);

			// Reset task tracking
			this.currentTaskId = null;
			this.taskStartTime = null;

			// The file watcher will trigger a reload
		} catch (error) {
			vscode.window.showErrorMessage(
				`Failed to mark task done: ${error instanceof Error ? error.message : "Unknown error"}`,
			);
		}
	}

	/**
	 * Update a task line in the file content to mark it done
	 */
	private updateTaskLineInContent(
		content: string,
		task: Task,
		actualMinutes: number,
	): string {
		const lines = content.split("\n");
		const updatedLines = lines.map((line) => {
			// Check if this line matches the task
			if (line.includes("- [ ]") && line.includes(task.title)) {
				// Change [ ] to [x]
				let updatedLine = line.replace("- [ ]", "- [x]");

				// Add @actual tag if we have elapsed time
				if (actualMinutes > 0) {
					const actualStr = this.formatDuration(actualMinutes);
					// Add before any trailing checkmark or at end
					if (updatedLine.includes("@est(")) {
						// Add after @est tag
						updatedLine = updatedLine.replace(
							/@est\([^)]+\)/,
							`$& @actual(${actualStr})`,
						);
					} else {
						// Add at end
						updatedLine = `${updatedLine.trimEnd()} @actual(${actualStr})`;
					}
				}

				return updatedLine;
			}
			return line;
		});

		return updatedLines.join("\n");
	}

	/**
	 * Update the metrics section to reflect completed tasks
	 */
	private updateMetricsInContent(content: string): string {
		const lines = content.split("\n");
		const dayPlan = parseDayPlan(content);

		if (!dayPlan) {
			return content;
		}

		// Count completed tasks (including the one we just completed)
		const completedCount = dayPlan.tasks.filter((t) => t.completed).length + 1;
		const totalCount = dayPlan.tasks.length;

		// Find and update the Completed line
		const updatedLines = lines.map((line) => {
			if (line.includes("Completed:") && line.includes("/")) {
				return line.replace(
					/Completed:\s*\d+\s*\/\s*\d+/,
					`Completed: ${completedCount}/${totalCount}`,
				);
			}
			return line;
		});

		return updatedLines.join("\n");
	}

	/**
	 * Format minutes as duration string (e.g., "1h30m", "45m")
	 */
	private formatDuration(minutes: number): string {
		const hours = Math.floor(minutes / 60);
		const mins = minutes % 60;

		if (hours > 0 && mins > 0) {
			return `${hours}h${mins}m`;
		}
		if (hours > 0) {
			return `${hours}h`;
		}
		return `${mins}m`;
	}

	/**
	 * Start tracking a specific task
	 */
	public startTask(taskId: string): void {
		if (!this.state.dayPlan) {
			return;
		}

		const task = this.state.dayPlan.tasks.find((t) => t.id === taskId);
		if (!task || task.completed) {
			return;
		}

		this.currentTaskId = taskId;
		this.taskStartTime = new Date();
		this.state.currentTask = task;
		this.state.taskElapsedMinutes = 0;

		this._onStateChange.fire(this.state);
	}

	/**
	 * Get the current state
	 */
	public getState(): CurrentState {
		return { ...this.state };
	}

	/**
	 * Get the path to today.md
	 */
	public getTodayFilePath(): string {
		return this.todayFilePath;
	}

	/**
	 * Dispose of resources
	 */
	public dispose(): void {
		if (this.updateInterval) {
			clearInterval(this.updateInterval);
			this.updateInterval = null;
		}

		for (const disposable of this.disposables) {
			disposable.dispose();
		}
	}
}
