/**
 * HTML generation for the sidebar webview
 */

import type * as vscode from "vscode";
import type { CurrentState } from "../state";
import type { Task } from "../types";

/**
 * Format minutes as a readable duration string
 */
function formatDuration(totalMinutes: number): string {
	if (totalMinutes <= 0) {
		return "0m";
	}

	const hours = Math.floor(totalMinutes / 60);
	const minutes = totalMinutes % 60;

	if (hours > 0 && minutes > 0) {
		return `${hours}h${minutes}m`;
	}
	if (hours > 0) {
		return `${hours}h`;
	}
	return `${minutes}m`;
}

/**
 * Format a TimeOfDay as a readable time string (e.g., "2:30pm")
 */
function formatTime(hour: number, minute: number): string {
	const period = hour >= 12 ? "pm" : "am";
	const displayHour = hour > 12 ? hour - 12 : hour === 0 ? 12 : hour;
	const displayMinute = minute.toString().padStart(2, "0");
	return `${displayHour}:${displayMinute}${period}`;
}

/**
 * Generate a progress bar HTML
 */
function progressBar(current: number, total: number, showText = true): string {
	const percentage = total > 0 ? Math.min((current / total) * 100, 100) : 0;
	const text = showText
		? `${formatDuration(current)} / ${formatDuration(total)}`
		: "";

	return `
		<div class="progress-bar">
			<div class="progress-fill" style="width: ${percentage}%"></div>
		</div>
		${text ? `<span class="progress-text">${text}</span>` : ""}
	`;
}

/**
 * Get the status icon for a task
 */
function getTaskStatusIcon(task: Task, isActive: boolean): string {
	if (task.completed) {
		return '<span class="status-icon done">&#10003;</span>';
	}
	if (isActive) {
		return '<span class="status-icon active">&rarr;</span>';
	}
	return '<span class="status-icon pending">&#9675;</span>';
}

/**
 * Generate the current task section HTML
 */
function getCurrentTaskSection(state: CurrentState): string {
	if (!state.currentTask) {
		return `
			<section class="section current-task-section">
				<h2>NOW</h2>
				<p class="no-task">No active task</p>
			</section>
		`;
	}

	const task = state.currentTask;
	const estimateMinutes = task.estimate?.totalMinutes ?? 45;
	const elapsed = state.taskElapsedMinutes;

	let anchorInfo = "";
	if (state.nextAnchor && state.minutesUntilAnchor > 0) {
		anchorInfo = `
			<p class="anchor-info">
				<span class="timer-icon">&#9201;</span>
				${state.minutesUntilAnchor}m until: ${state.nextAnchor.title}
			</p>
		`;
	}

	return `
		<section class="section current-task-section">
			<h2>NOW: ${task.title}</h2>
			<div class="task-progress">
				${progressBar(elapsed, estimateMinutes)}
				<span class="elapsed-info">${elapsed}m elapsed / ${estimateMinutes}m est</span>
			</div>
			${anchorInfo}
			<div class="action-buttons">
				<button class="btn btn-primary" onclick="markDone()">&#10003; Done</button>
				<button class="btn btn-secondary" onclick="switchTask()">&rarr; Switch Task</button>
			</div>
		</section>
	`;
}

/**
 * Generate the pace section HTML
 */
function getPaceSection(state: CurrentState): string {
	if (!state.dayPlan) {
		return "";
	}

	// Calculate total and completed work time
	const tasks = state.dayPlan.tasks;
	const completedMinutes = tasks
		.filter((t) => t.completed)
		.reduce(
			(sum, t) =>
				sum + (t.actual?.totalMinutes ?? t.estimate?.totalMinutes ?? 30),
			0,
		);

	// Add elapsed time on current task
	const totalElapsed = completedMinutes + state.taskElapsedMinutes;

	// Calculate total estimated work for the day
	const totalEstimated = tasks.reduce(
		(sum, t) => sum + (t.estimate?.totalMinutes ?? 30),
		0,
	);

	let statusIcon: string;
	let statusText: string;

	switch (state.paceStatus) {
		case "on-track":
			statusIcon = "&#10003;";
			statusText =
				state.paceBufferMinutes >= 0
					? `On track (+${state.paceBufferMinutes}m buffer)`
					: "On track";
			break;
		case "tight":
			statusIcon = "&#9888;";
			statusText = `Tight (${state.paceBufferMinutes}m)`;
			break;
		case "behind":
			statusIcon = "&#10007;";
			statusText = `Behind (${state.paceBufferMinutes}m)`;
			break;
	}

	return `
		<section class="section pace-section">
			<h2>PACE</h2>
			<div class="pace-progress">
				${progressBar(totalElapsed, totalEstimated)}
			</div>
			<p class="pace-status pace-${state.paceStatus}">
				<span>${statusIcon}</span> ${statusText}
			</p>
		</section>
	`;
}

/**
 * Generate the task list section HTML
 */
function getTaskListSection(state: CurrentState): string {
	if (!state.dayPlan || state.dayPlan.tasks.length === 0) {
		return `
			<section class="section tasks-section">
				<h2>TODAY'S TASKS</h2>
				<p class="no-tasks">No tasks for today</p>
			</section>
		`;
	}

	const currentTaskId = state.currentTask?.id;
	const taskItems = state.dayPlan.tasks
		.map((task) => {
			const isActive = task.id === currentTaskId;
			const icon = getTaskStatusIcon(task, isActive);
			const estimateMinutes = task.estimate?.totalMinutes ?? 30;

			let timeDisplay: string;
			if (task.completed && task.actual) {
				timeDisplay = formatDuration(task.actual.totalMinutes);
			} else if (isActive) {
				timeDisplay = `${state.taskElapsedMinutes}m/${estimateMinutes}m`;
			} else {
				timeDisplay = formatDuration(estimateMinutes);
			}

			const classes = [
				"task-item",
				task.completed ? "completed" : "",
				isActive ? "active" : "",
			]
				.filter(Boolean)
				.join(" ");

			return `
				<div class="${classes}" data-task-id="${task.id}">
					${icon}
					<span class="task-title">${task.title}</span>
					<span class="task-time">${timeDisplay}</span>
				</div>
			`;
		})
		.join("");

	return `
		<section class="section tasks-section">
			<h2>TODAY'S TASKS</h2>
			<div class="task-list">
				${taskItems}
			</div>
		</section>
	`;
}

/**
 * Generate the habits section HTML
 */
function getHabitsSection(state: CurrentState): string {
	if (!state.dayPlan) {
		return "";
	}

	const habits = state.dayPlan.habits;
	const completedCount = habits.filter((h) => h.completed).length;
	const totalCount = habits.length;

	if (totalCount === 0) {
		return "";
	}

	return `
		<section class="section habits-section">
			<h2>HABITS</h2>
			<div class="habits-progress">
				${progressBar(completedCount, totalCount, false)}
				<span class="habits-count">${completedCount}/${totalCount}</span>
			</div>
		</section>
	`;
}

/**
 * Get the current date formatted for display
 */
function getFormattedDate(): string {
	const now = new Date();
	const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
	const months = [
		"Jan",
		"Feb",
		"Mar",
		"Apr",
		"May",
		"Jun",
		"Jul",
		"Aug",
		"Sep",
		"Oct",
		"Nov",
		"Dec",
	];

	return `${days[now.getDay()]} ${months[now.getMonth()]} ${now.getDate()}`;
}

/**
 * Generate the complete HTML for the sidebar webview
 */
export function getSidebarHtml(
	webview: vscode.Webview,
	state: CurrentState,
	nonce: string,
): string {
	const dateDisplay = getFormattedDate();

	return `<!DOCTYPE html>
<html lang="en">
<head>
	<meta charset="UTF-8">
	<meta name="viewport" content="width=device-width, initial-scale=1.0">
	<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}';">
	<title>Morning Ritual</title>
	<style nonce="${nonce}">
		* {
			box-sizing: border-box;
			margin: 0;
			padding: 0;
		}

		body {
			font-family: var(--vscode-font-family);
			font-size: var(--vscode-font-size);
			color: var(--vscode-foreground);
			background-color: var(--vscode-sideBar-background);
			padding: 12px;
			line-height: 1.4;
		}

		.header {
			display: flex;
			justify-content: space-between;
			align-items: center;
			padding-bottom: 12px;
			border-bottom: 1px solid var(--vscode-panel-border);
			margin-bottom: 12px;
		}

		.header h1 {
			font-size: 13px;
			font-weight: 600;
			text-transform: uppercase;
			letter-spacing: 0.5px;
			color: var(--vscode-foreground);
		}

		.header .date {
			font-size: 12px;
			color: var(--vscode-descriptionForeground);
		}

		.section {
			padding: 12px 0;
			border-bottom: 1px solid var(--vscode-panel-border);
		}

		.section:last-child {
			border-bottom: none;
		}

		.section h2 {
			font-size: 11px;
			font-weight: 600;
			text-transform: uppercase;
			letter-spacing: 0.5px;
			color: var(--vscode-descriptionForeground);
			margin-bottom: 8px;
		}

		.current-task-section h2 {
			color: var(--vscode-foreground);
			font-size: 13px;
		}

		.no-task, .no-tasks {
			color: var(--vscode-descriptionForeground);
			font-style: italic;
		}

		.task-progress {
			margin: 8px 0;
		}

		.progress-bar {
			height: 6px;
			background-color: var(--vscode-progressBar-background);
			border-radius: 3px;
			overflow: hidden;
			opacity: 0.3;
		}

		.progress-fill {
			height: 100%;
			background-color: var(--vscode-progressBar-background);
			opacity: 1;
			transition: width 0.3s ease;
		}

		.progress-bar + .progress-fill {
			margin-left: 0;
		}

		/* Make progress-bar container show unfilled portion */
		.progress-bar {
			position: relative;
		}

		.progress-fill {
			position: absolute;
			top: 0;
			left: 0;
			background-color: var(--vscode-button-background);
		}

		.progress-text, .elapsed-info {
			display: block;
			font-size: 11px;
			color: var(--vscode-descriptionForeground);
			margin-top: 4px;
		}

		.anchor-info {
			font-size: 12px;
			color: var(--vscode-descriptionForeground);
			margin: 8px 0;
		}

		.timer-icon {
			margin-right: 4px;
		}

		.action-buttons {
			display: flex;
			gap: 8px;
			margin-top: 12px;
		}

		.btn {
			flex: 1;
			padding: 6px 12px;
			border: none;
			border-radius: 4px;
			font-size: 12px;
			cursor: pointer;
			font-family: inherit;
		}

		.btn-primary {
			background-color: var(--vscode-button-background);
			color: var(--vscode-button-foreground);
		}

		.btn-primary:hover {
			background-color: var(--vscode-button-hoverBackground);
		}

		.btn-secondary {
			background-color: var(--vscode-button-secondaryBackground);
			color: var(--vscode-button-secondaryForeground);
		}

		.btn-secondary:hover {
			background-color: var(--vscode-button-secondaryHoverBackground);
		}

		.pace-progress {
			margin: 8px 0;
		}

		.pace-status {
			font-size: 12px;
			margin-top: 4px;
		}

		.pace-on-track {
			color: var(--vscode-charts-green);
		}

		.pace-tight {
			color: var(--vscode-charts-yellow);
		}

		.pace-behind {
			color: var(--vscode-charts-red);
		}

		.task-list {
			display: flex;
			flex-direction: column;
			gap: 6px;
		}

		.task-item {
			display: flex;
			align-items: center;
			gap: 8px;
			padding: 4px 0;
			font-size: 12px;
		}

		.task-item.completed {
			opacity: 0.6;
		}

		.task-item.active {
			color: var(--vscode-foreground);
			font-weight: 500;
		}

		.status-icon {
			width: 16px;
			text-align: center;
			flex-shrink: 0;
		}

		.status-icon.done {
			color: var(--vscode-charts-green);
		}

		.status-icon.active {
			color: var(--vscode-button-background);
		}

		.status-icon.pending {
			color: var(--vscode-descriptionForeground);
		}

		.task-title {
			flex: 1;
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}

		.task-time {
			color: var(--vscode-descriptionForeground);
			flex-shrink: 0;
		}

		.habits-progress {
			display: flex;
			align-items: center;
			gap: 8px;
		}

		.habits-progress .progress-bar {
			flex: 1;
		}

		.habits-count {
			font-size: 12px;
			color: var(--vscode-descriptionForeground);
			flex-shrink: 0;
		}
	</style>
</head>
<body>
	<header class="header">
		<h1>Morning Ritual</h1>
		<span class="date">${dateDisplay}</span>
	</header>

	${getCurrentTaskSection(state)}
	${getPaceSection(state)}
	${getTaskListSection(state)}
	${getHabitsSection(state)}

	<script nonce="${nonce}">
		const vscode = acquireVsCodeApi();

		function markDone() {
			vscode.postMessage({ type: "markDone" });
		}

		function switchTask() {
			vscode.postMessage({ type: "switchTask" });
		}

		function startTask(taskId) {
			vscode.postMessage({ type: "startTask", taskId: taskId });
		}

		// Make task items clickable to start them
		document.querySelectorAll(".task-item:not(.completed)").forEach(item => {
			item.style.cursor = "pointer";
			item.addEventListener("click", () => {
				const taskId = item.getAttribute("data-task-id");
				if (taskId) {
					startTask(taskId);
				}
			});
		});
	</script>
</body>
</html>`;
}
