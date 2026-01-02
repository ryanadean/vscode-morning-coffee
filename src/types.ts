/**
 * Type definitions for Morning Ritual extension
 */

/**
 * Priority levels for tasks
 */
export type Priority = "high" | "medium" | "low";

/**
 * Duration in minutes
 */
export interface Duration {
	hours: number;
	minutes: number;
	totalMinutes: number;
}

/**
 * Time of day (24-hour format)
 */
export interface TimeOfDay {
	hour: number;
	minute: number;
}

/**
 * Time range with start and end times
 */
export interface TimeRange {
	start: TimeOfDay;
	end: TimeOfDay;
}

/**
 * Anchor types - immovable time blocks
 */
export type AnchorType = "Meeting" | "Anchor";

/**
 * An anchor is an immovable time block (meeting, lunch, etc.)
 */
export interface Anchor {
	id: string;
	timeRange: TimeRange;
	type: AnchorType;
	title: string;
}

/**
 * A task is a flexible work item with optional time and metadata
 */
export interface Task {
	id: string;
	title: string;
	completed: boolean;
	scheduledTime?: TimeOfDay;
	estimate?: Duration;
	actual?: Duration;
	priority?: Priority;
}

/**
 * A habit is a timed routine with checklist items
 */
export interface Habit {
	id: string;
	time: TimeOfDay;
	completed: boolean;
	label: string;
	items: string[];
}

/**
 * Metrics summary for the day
 */
export interface Metrics {
	completedTasks: number;
	totalTasks: number;
	focusTime: Duration;
	availableTime: Duration;
	habitsCompleted: number;
	habitsTotal: number;
	estimateAccuracy?: Duration;
	estimateAhead: boolean;
}

/**
 * Complete day plan parsed from today.md
 */
export interface DayPlan {
	date: Date;
	anchors: Anchor[];
	tasks: Task[];
	habits: Habit[];
	metrics: Metrics;
}
