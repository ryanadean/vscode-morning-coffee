/**
 * SidebarProvider - WebviewViewProvider implementation for the Morning Ritual sidebar
 */

import * as vscode from "vscode";
import type { CurrentState, StateManager } from "../state";
import type { Task } from "../types";
import { getSidebarHtml } from "./getHtml";

/**
 * SidebarProvider implements vscode.WebviewViewProvider to render
 * the Morning Ritual sidebar panel with interactive task management
 */
export class SidebarProvider implements vscode.WebviewViewProvider {
	public static readonly viewType = "morningRitual.sidebar";

	private view?: vscode.WebviewView;
	private readonly disposables: vscode.Disposable[] = [];

	constructor(
		private readonly extensionUri: vscode.Uri,
		private readonly stateManager: StateManager,
	) {
		// Listen to state changes and update the webview
		this.disposables.push(
			this.stateManager.onStateChange((state) => {
				this.updateWebview(state);
			}),
		);
	}

	/**
	 * Called when the webview view is resolved (becomes visible)
	 */
	public resolveWebviewView(
		webviewView: vscode.WebviewView,
		_context: vscode.WebviewViewResolveContext,
		_token: vscode.CancellationToken,
	): void {
		this.view = webviewView;

		// Configure webview options
		webviewView.webview.options = {
			enableScripts: true,
			localResourceRoots: [this.extensionUri],
		};

		// Set initial HTML content
		const state = this.stateManager.getState();
		const nonce = this.generateNonce();
		webviewView.webview.html = getSidebarHtml(
			webviewView.webview,
			state,
			nonce,
		);

		// Handle messages from the webview
		webviewView.webview.onDidReceiveMessage(
			async (message) => {
				await this.handleMessage(message);
			},
			undefined,
			this.disposables,
		);

		// Handle visibility changes
		webviewView.onDidChangeVisibility(
			() => {
				if (webviewView.visible) {
					this.updateWebview(this.stateManager.getState());
				}
			},
			undefined,
			this.disposables,
		);
	}

	/**
	 * Handle messages received from the webview
	 */
	private async handleMessage(message: {
		type: string;
		taskId?: string;
	}): Promise<void> {
		switch (message.type) {
			case "markDone":
				await this.handleMarkDone();
				break;

			case "startTask":
				if (message.taskId) {
					this.handleStartTask(message.taskId);
				}
				break;

			case "switchTask":
				await this.handleSwitchTask();
				break;
		}
	}

	/**
	 * Handle the "mark done" action
	 */
	private async handleMarkDone(): Promise<void> {
		const state = this.stateManager.getState();
		if (!state.currentTask) {
			vscode.window.showWarningMessage("No active task to complete.");
			return;
		}

		const taskId = state.currentTask.id;
		await this.stateManager.markTaskDone(taskId);

		// Show transition notification
		this.showTransitionNotification();
	}

	/**
	 * Handle the "start task" action
	 */
	private handleStartTask(taskId: string): void {
		this.stateManager.startTask(taskId);
	}

	/**
	 * Handle the "switch task" action - show quick pick of incomplete tasks
	 */
	private async handleSwitchTask(): Promise<void> {
		const state = this.stateManager.getState();
		if (!state.dayPlan) {
			vscode.window.showWarningMessage("No day plan loaded.");
			return;
		}

		const incompleteTasks = state.dayPlan.tasks.filter(
			(t) => !t.completed && t.id !== state.currentTask?.id,
		);

		if (incompleteTasks.length === 0) {
			vscode.window.showInformationMessage(
				"No other tasks available to switch to.",
			);
			return;
		}

		const items = incompleteTasks.map((task) => ({
			label: task.title,
			description: task.estimate
				? `~${task.estimate.totalMinutes}m`
				: undefined,
			task,
		}));

		const selected = await vscode.window.showQuickPick(items, {
			placeHolder: "Select a task to switch to",
			title: "Switch Task",
		});

		if (selected) {
			this.stateManager.startTask(selected.task.id);
		}
	}

	/**
	 * Show a transition notification based on gap to next anchor
	 */
	private showTransitionNotification(): void {
		const state = this.stateManager.getState();
		const gap = state.minutesUntilAnchor;

		if (gap > 0 && gap < 10 && state.nextAnchor) {
			// Short gap - suggest a break
			vscode.window.showInformationMessage(
				`Task completed! Short gap (${gap}m). Take a break before: ${state.nextAnchor.title}`,
			);
		} else if (gap >= 10 && gap < 30 && state.dayPlan) {
			// Medium gap - suggest quick wins
			const quickWins = state.dayPlan.tasks.filter(
				(t) => !t.completed && t.estimate && t.estimate.totalMinutes <= gap,
			);

			if (quickWins.length > 0) {
				const suggestions = quickWins
					.slice(0, 3)
					.map((t) => t.title)
					.join(", ");
				vscode.window.showInformationMessage(
					`Task completed! ${gap}m until next anchor. Quick wins: ${suggestions}`,
				);
			} else {
				this.suggestNextPriorityTask();
			}
		} else {
			// Long gap or no anchor - suggest next priority task
			this.suggestNextPriorityTask();
		}
	}

	/**
	 * Suggest the next priority task
	 */
	private suggestNextPriorityTask(): void {
		const state = this.stateManager.getState();
		if (!state.dayPlan) {
			vscode.window.showInformationMessage("Task completed!");
			return;
		}

		const nextTask = state.dayPlan.tasks.find((t) => !t.completed);

		if (nextTask) {
			const estimateText = nextTask.estimate
				? ` (~${nextTask.estimate.totalMinutes}m)`
				: "";
			vscode.window.showInformationMessage(
				`Task completed! Next up: ${nextTask.title}${estimateText}`,
			);
		} else {
			// Check habits
			const incompleteHabits = state.dayPlan.habits.filter((h) => !h.completed);
			if (incompleteHabits.length > 0) {
				vscode.window.showInformationMessage(
					`All tasks done! Don't forget your habits (${incompleteHabits.length} remaining)`,
				);
			} else {
				vscode.window.showInformationMessage(
					"All tasks and habits completed! Great job!",
				);
			}
		}
	}

	/**
	 * Update the webview with new state
	 */
	private updateWebview(state: CurrentState): void {
		if (!this.view?.visible) {
			return;
		}

		const nonce = this.generateNonce();
		this.view.webview.html = getSidebarHtml(this.view.webview, state, nonce);
	}

	/**
	 * Generate a random nonce for CSP
	 */
	private generateNonce(): string {
		const chars =
			"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
		let nonce = "";
		for (let i = 0; i < 32; i++) {
			nonce += chars.charAt(Math.floor(Math.random() * chars.length));
		}
		return nonce;
	}

	/**
	 * Dispose of resources
	 */
	public dispose(): void {
		for (const disposable of this.disposables) {
			disposable.dispose();
		}
	}
}
