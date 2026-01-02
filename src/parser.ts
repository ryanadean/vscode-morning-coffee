/**
 * Parser module for today.md files
 */

import type {
	Anchor,
	AnchorType,
	DayPlan,
	Duration,
	Habit,
	Metrics,
	Priority,
	Task,
	TimeOfDay,
	TimeRange,
} from "./types";

/**
 * Generate a slug ID from a title string
 */
export function generateSlug(title: string): string {
	return title
		.toLowerCase()
		.trim()
		.replace(/[^a-z0-9\s-]/g, "")
		.replace(/\s+/g, "-")
		.replace(/-+/g, "-")
		.replace(/^-|-$/g, "");
}

/**
 * Parse a time string like "10:35" into TimeOfDay
 */
export function parseTime(timeStr: string): TimeOfDay | null {
	const match = timeStr.trim().match(/^(\d{1,2}):(\d{2})$/);
	if (!match) {
		return null;
	}
	const hour = Number.parseInt(match[1] ?? "0", 10);
	const minute = Number.parseInt(match[2] ?? "0", 10);
	if (hour < 0 || hour > 23 || minute < 0 || minute > 59) {
		return null;
	}
	return { hour, minute };
}

/**
 * Parse a time range like "10:35-11:00" into TimeRange
 */
export function parseTimeRange(rangeStr: string): TimeRange | null {
	const parts = rangeStr.split("-");
	if (parts.length !== 2) {
		return null;
	}
	const start = parseTime(parts[0] ?? "");
	const end = parseTime(parts[1] ?? "");
	if (!start || !end) {
		return null;
	}
	return { start, end };
}

/**
 * Parse a duration string like "1h30m", "45m", "2h" into Duration
 */
export function parseDuration(durationStr: string): Duration | null {
	const str = durationStr.trim();
	let hours = 0;
	let minutes = 0;

	// Match hours
	const hourMatch = str.match(/(\d+)h/);
	if (hourMatch) {
		hours = Number.parseInt(hourMatch[1] ?? "0", 10);
	}

	// Match minutes
	const minMatch = str.match(/(\d+)m/);
	if (minMatch) {
		minutes = Number.parseInt(minMatch[1] ?? "0", 10);
	}

	// If no hours or minutes found, invalid format
	if (!hourMatch && !minMatch) {
		return null;
	}

	return {
		hours,
		minutes,
		totalMinutes: hours * 60 + minutes,
	};
}

/**
 * Parse a priority string like "high", "medium", "low" into Priority
 */
export function parsePriority(priorityStr: string): Priority | null {
	const normalized = priorityStr.trim().toLowerCase();
	if (
		normalized === "high" ||
		normalized === "medium" ||
		normalized === "low"
	) {
		return normalized;
	}
	return null;
}

/**
 * Parse the date from the header line "# Today: 2026-01-02"
 */
export function parseDate(line: string): Date | null {
	const match = line.match(/^#\s*Today:\s*(\d{4}-\d{2}-\d{2})/);
	if (!match) {
		return null;
	}
	const date = new Date(`${match[1]}T00:00:00`);
	if (Number.isNaN(date.getTime())) {
		return null;
	}
	return date;
}

/**
 * Parse an anchor line like "- 10:35-11:00 | Meeting | 1:1 with Sarah"
 */
export function parseAnchorLine(line: string): Anchor | null {
	const match = line.match(
		/^-\s*(\d{1,2}:\d{2}-\d{1,2}:\d{2})\s*\|\s*(Meeting|Anchor)\s*\|\s*(.+)$/,
	);
	if (!match) {
		return null;
	}

	const timeRange = parseTimeRange(match[1] ?? "");
	if (!timeRange) {
		return null;
	}

	const type = match[2] as AnchorType;
	const title = (match[3] ?? "").trim();

	return {
		id: generateSlug(title),
		timeRange,
		type,
		title,
	};
}

/**
 * Parse a task line like "- [x] 09:00 | Finish API refactor | @est(1h30m) @actual(1h15m) @priority(high) ✓"
 * or "- [ ] Review PRs | @est(45m) @priority(medium)"
 */
export function parseTaskLine(line: string): Task | null {
	// Match checkbox at start
	const checkboxMatch = line.match(/^-\s*\[([ x])\]\s*/);
	if (!checkboxMatch) {
		return null;
	}

	const completed = checkboxMatch[1] === "x";
	let rest = line.slice(checkboxMatch[0].length);

	// Try to match optional time at start
	let scheduledTime: TimeOfDay | undefined;
	const timeMatch = rest.match(/^(\d{1,2}:\d{2})\s*\|\s*/);
	if (timeMatch) {
		scheduledTime = parseTime(timeMatch[1] ?? "") ?? undefined;
		rest = rest.slice(timeMatch[0].length);
	}

	// Split by | to get title and tags
	const pipeIndex = rest.indexOf("|");
	let title: string;
	let tagsStr: string;

	if (pipeIndex !== -1) {
		title = rest.slice(0, pipeIndex).trim();
		tagsStr = rest.slice(pipeIndex + 1);
	} else {
		// No pipe, might have inline tags after title
		title = rest;
		tagsStr = rest;
	}

	// Remove completion checkmark from title if present
	title = title.replace(/\s*✓\s*$/, "").trim();

	// Remove any @tags from title
	title = title.replace(/@\w+\([^)]*\)/g, "").trim();

	if (!title) {
		return null;
	}

	// Parse tags
	let estimate: Duration | undefined;
	let actual: Duration | undefined;
	let priority: Priority | undefined;

	const estMatch = tagsStr.match(/@est\(([^)]+)\)/);
	if (estMatch) {
		estimate = parseDuration(estMatch[1] ?? "") ?? undefined;
	}

	const actualMatch = tagsStr.match(/@actual\(([^)]+)\)/);
	if (actualMatch) {
		actual = parseDuration(actualMatch[1] ?? "") ?? undefined;
	}

	const priorityMatch = tagsStr.match(/@priority\(([^)]+)\)/);
	if (priorityMatch) {
		priority = parsePriority(priorityMatch[1] ?? "") ?? undefined;
	}

	return {
		id: generateSlug(title),
		title,
		completed,
		scheduledTime,
		estimate,
		actual,
		priority,
	};
}

/**
 * Parse a habit line like "- [x] 09:00 transition: stretch, water"
 */
export function parseHabitLine(line: string): Habit | null {
	const match = line.match(
		/^-\s*\[([ x])\]\s*(\d{1,2}:\d{2})\s+(\w+):\s*(.+)$/,
	);
	if (!match) {
		return null;
	}

	const completed = match[1] === "x";
	const time = parseTime(match[2] ?? "");
	if (!time) {
		return null;
	}

	const label = (match[3] ?? "").trim();
	const itemsStr = (match[4] ?? "").trim();
	const items = itemsStr
		.split(",")
		.map((s) => s.trim())
		.filter(Boolean);

	return {
		id: generateSlug(`${match[2]}-${label}`),
		time,
		completed,
		label,
		items,
	};
}

/**
 * Parse the metrics section
 */
export function parseMetrics(lines: string[]): Metrics {
	let completedTasks = 0;
	let totalTasks = 0;
	let focusTime: Duration = { hours: 0, minutes: 0, totalMinutes: 0 };
	let availableTime: Duration = { hours: 0, minutes: 0, totalMinutes: 0 };
	let habitsCompleted = 0;
	let habitsTotal = 0;
	let estimateAccuracy: Duration | undefined;
	let estimateAhead = true;

	for (const line of lines) {
		// Parse "Completed: 1/5 tasks"
		const completedMatch = line.match(/Completed:\s*(\d+)\s*\/\s*(\d+)/);
		if (completedMatch) {
			completedTasks = Number.parseInt(completedMatch[1] ?? "0", 10);
			totalTasks = Number.parseInt(completedMatch[2] ?? "0", 10);
		}

		// Parse "Focus time: 1h15m / 5h available"
		const focusMatch = line.match(
			/Focus time:\s*(\d+h?\d*m?)\s*\/\s*(\d+h?\d*m?)/,
		);
		if (focusMatch) {
			focusTime = parseDuration(focusMatch[1] ?? "") ?? focusTime;
			availableTime = parseDuration(focusMatch[2] ?? "") ?? availableTime;
		}

		// Parse "Habits: 1/8"
		const habitsMatch = line.match(/Habits:\s*(\d+)\s*\/\s*(\d+)/);
		if (habitsMatch) {
			habitsCompleted = Number.parseInt(habitsMatch[1] ?? "0", 10);
			habitsTotal = Number.parseInt(habitsMatch[2] ?? "0", 10);
		}

		// Parse "Estimate accuracy: +15m (ahead)" or "-10m (behind)"
		const accuracyMatch = line.match(/Estimate accuracy:\s*([+-])(\d+h?\d*m?)/);
		if (accuracyMatch) {
			estimateAhead = accuracyMatch[1] === "+";
			estimateAccuracy = parseDuration(accuracyMatch[2] ?? "") ?? undefined;
		}
	}

	return {
		completedTasks,
		totalTasks,
		focusTime,
		availableTime,
		habitsCompleted,
		habitsTotal,
		estimateAccuracy,
		estimateAhead,
	};
}

/**
 * Section types in the markdown file
 */
type Section = "none" | "anchors" | "tasks" | "habits" | "metrics";

/**
 * Parse a complete today.md file content into a DayPlan
 */
export function parseDayPlan(content: string): DayPlan | null {
	const lines = content.split("\n");
	let date: Date | null = null;
	const anchors: Anchor[] = [];
	const tasks: Task[] = [];
	const habits: Habit[] = [];
	const metricsLines: string[] = [];

	let currentSection: Section = "none";

	for (const line of lines) {
		const trimmedLine = line.trim();

		// Skip empty lines
		if (!trimmedLine) {
			continue;
		}

		// Parse date header
		if (trimmedLine.startsWith("# Today:")) {
			date = parseDate(trimmedLine);
			continue;
		}

		// Detect section headers
		if (trimmedLine.startsWith("## Anchors")) {
			currentSection = "anchors";
			continue;
		}
		if (trimmedLine.startsWith("## Tasks")) {
			currentSection = "tasks";
			continue;
		}
		if (trimmedLine.startsWith("## Habits")) {
			currentSection = "habits";
			continue;
		}
		if (trimmedLine.startsWith("## Metrics")) {
			currentSection = "metrics";
			continue;
		}

		// Parse content based on current section
		if (currentSection === "anchors" && trimmedLine.startsWith("-")) {
			const anchor = parseAnchorLine(trimmedLine);
			if (anchor) {
				anchors.push(anchor);
			}
		} else if (currentSection === "tasks" && trimmedLine.startsWith("-")) {
			const task = parseTaskLine(trimmedLine);
			if (task) {
				tasks.push(task);
			}
		} else if (currentSection === "habits" && trimmedLine.startsWith("-")) {
			const habit = parseHabitLine(trimmedLine);
			if (habit) {
				habits.push(habit);
			}
		} else if (currentSection === "metrics" && trimmedLine.startsWith("-")) {
			metricsLines.push(trimmedLine);
		}
	}

	if (!date) {
		return null;
	}

	const metrics = parseMetrics(metricsLines);

	return {
		date,
		anchors,
		tasks,
		habits,
		metrics,
	};
}
