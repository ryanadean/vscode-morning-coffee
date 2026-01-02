/**
 * StatusBarManager - Displays current task and pace in the VSCode status bar
 */

import * as vscode from "vscode";
import type { CurrentState, PaceStatus } from "./state";

/**
 * StatusBarManager creates and manages a status bar item that shows:
 * - Current task name (truncated)
 * - Time until next anchor
 * - Pace status with color-coding
 */
export class StatusBarManager implements vscode.Disposable {
	private readonly statusBarItem: vscode.StatusBarItem;

	constructor() {
		// Create status bar item on the left side with priority 100
		this.statusBarItem = vscode.window.createStatusBarItem(
			vscode.StatusBarAlignment.Left,
			100,
		);

		// Set command to open today.md when clicked
		this.statusBarItem.command = "morningRitual.openToday";

		// Show the status bar item
		this.statusBarItem.show();

		// Set initial state
		this.showNoplan();
	}

	/**
	 * Update the status bar display based on current state
	 */
	public update(state: CurrentState): void {
		if (!state.dayPlan || !state.currentTask) {
			this.showNoplan();
			return;
		}

		const icon = this.getPaceIcon(state.paceStatus);
		const taskName = this.truncate(state.currentTask.title, 20);
		const timeUntilAnchor = state.nextAnchor
			? `${this.formatMinutes(state.minutesUntilAnchor)} until ${state.nextAnchor.title}`
			: "";
		const paceText = this.getPaceText(
			state.paceStatus,
			state.paceBufferMinutes,
		);

		// Build status bar text
		let text = `${icon} ${taskName}`;
		if (timeUntilAnchor) {
			text += ` | ${timeUntilAnchor}`;
		}
		if (paceText) {
			text += ` | ${paceText}`;
		}

		this.statusBarItem.text = text;
		this.statusBarItem.backgroundColor = this.getPaceBackground(
			state.paceStatus,
		);
		this.statusBarItem.tooltip = this.buildTooltip(state);
	}

	/**
	 * Show the "no plan loaded" state
	 */
	private showNoplan(): void {
		this.statusBarItem.text = "☀ Morning Ritual: No plan loaded";
		this.statusBarItem.backgroundColor = undefined;
		this.statusBarItem.tooltip = new vscode.MarkdownString(
			"Click to open today's plan",
		);
	}

	/**
	 * Build a rich tooltip with details
	 */
	private buildTooltip(state: CurrentState): vscode.MarkdownString {
		const md = new vscode.MarkdownString();
		md.isTrusted = true;

		// Current Task
		if (state.currentTask) {
			md.appendMarkdown(`**Current Task:** ${state.currentTask.title}\n\n`);

			// Elapsed vs estimate time
			const elapsed = this.formatMinutes(state.taskElapsedMinutes);
			const estimate = state.currentTask.estimate
				? this.formatMinutes(state.currentTask.estimate.totalMinutes)
				: "no estimate";
			md.appendMarkdown(`**Time:** ${elapsed} elapsed / ${estimate}\n\n`);
		}

		// Next anchor info
		if (state.nextAnchor) {
			md.appendMarkdown(
				`**Next Anchor:** ${state.nextAnchor.title} in ${this.formatMinutes(state.minutesUntilAnchor)}\n\n`,
			);
		}

		// Pace status
		const paceIcon = this.getPaceIcon(state.paceStatus);
		const paceLabel = this.getPaceLabel(state.paceStatus);
		const bufferText =
			state.paceBufferMinutes >= 0
				? `+${this.formatMinutes(state.paceBufferMinutes)} buffer`
				: `${this.formatMinutes(Math.abs(state.paceBufferMinutes))} ${state.paceStatus === "tight" ? "tight" : "behind"}`;

		md.appendMarkdown(`**Pace:** ${paceIcon} ${paceLabel} (${bufferText})`);

		return md;
	}

	/**
	 * Truncate a string with ellipsis if it exceeds maxLen
	 */
	private truncate(str: string, maxLen: number): string {
		if (str.length <= maxLen) {
			return str;
		}
		return `${str.slice(0, maxLen - 1)}…`;
	}

	/**
	 * Format minutes as "38m" or "1h12m"
	 */
	private formatMinutes(minutes: number): string {
		if (minutes < 0) {
			return `-${this.formatMinutes(Math.abs(minutes))}`;
		}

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
	 * Get the pace icon based on status
	 */
	private getPaceIcon(status: PaceStatus): string {
		switch (status) {
			case "on-track":
				return "✓";
			case "tight":
				return "⚠";
			case "behind":
				return "✖";
		}
	}

	/**
	 * Get a human-readable label for pace status
	 */
	private getPaceLabel(status: PaceStatus): string {
		switch (status) {
			case "on-track":
				return "On Track";
			case "tight":
				return "Tight";
			case "behind":
				return "Behind";
		}
	}

	/**
	 * Get the pace text for display
	 */
	private getPaceText(status: PaceStatus, bufferMinutes: number): string {
		const absBuffer = Math.abs(bufferMinutes);
		const formattedTime = this.formatMinutes(absBuffer);

		switch (status) {
			case "on-track":
				return `+${formattedTime} buffer`;
			case "tight":
				return `-${formattedTime} tight`;
			case "behind":
				return `-${formattedTime} behind`;
		}
	}

	/**
	 * Get the background ThemeColor based on pace status
	 */
	private getPaceBackground(status: PaceStatus): vscode.ThemeColor | undefined {
		switch (status) {
			case "on-track":
				return undefined;
			case "tight":
				return new vscode.ThemeColor("statusBarItem.warningBackground");
			case "behind":
				return new vscode.ThemeColor("statusBarItem.errorBackground");
		}
	}

	/**
	 * Dispose of the status bar item
	 */
	public dispose(): void {
		this.statusBarItem.dispose();
	}
}
