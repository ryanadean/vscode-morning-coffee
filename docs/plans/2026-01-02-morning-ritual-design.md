# Morning Ritual - Design Document

**Date:** 2026-01-02
**Status:** Ready for implementation

## Overview

Morning Ritual is a personal productivity system for ADHD-friendly daily structure, built as a VSCode/Cursor extension with markdown file storage.

### Problem Statement

Executive functioning challenges (ADHD) in a demanding remote engineering leadership role:
- Time blindness and context switching costs
- Difficulty prioritizing when everything feels urgent
- Healthy habits get dropped when work is demanding
- Lack of structure leads to misprioritization

### Design Principles

- **AI handles input** - Tasks, goals, reflections created/edited via Cursor prompts
- **Extension handles output** - Display, notifications, state updates during the day
- **Files are source of truth** - Simple markdown, human-readable, no database
- **ADHD-adapted** - No streak guilt, flexible structure, external scaffolding

---

## Architecture

```
┌─────────────────────────────────────────────────────────┐
│              Cursor AI (Morning & Evening)              │
│         (Generates schedule, calculates metrics)        │
└─────────────────────┬───────────────────────────────────┘
                      │ writes
                      ▼
┌─────────────────────────────────────────────────────────┐
│                 ~/.morning-ritual/                       │
│       today.md | tasks.md | habits.md | journal/        │
└─────────────────────┬───────────────────────────────────┘
                      │ watches, reads, updates
                      ▼
┌─────────────────────────────────────────────────────────┐
│              VSCode/Cursor Extension                     │
│  ┌─────────────┐ ┌─────────────┐ ┌──────────────────┐   │
│  │  Sidebar    │ │  Status Bar │ │  Notifications   │   │
│  │  (tasks,    │ │  (current,  │ │  (transitions,   │   │
│  │   pace,     │ │   pace,     │ │   suggestions)   │   │
│  │   habits)   │ │   next)     │ │                  │   │
│  └─────────────┘ └─────────────┘ └──────────────────┘   │
└─────────────────────────────────────────────────────────┘
```

---

## Daily Flow

### Morning Ritual (AI-driven)
1. Read calendar, tasks.md, habits.md
2. Calculate available focus blocks (gaps between meetings/anchors)
3. Assign tasks to blocks by priority + complexity + duration
4. Generate today.md with schedule
5. Check with user if conflicts or overload

### During Day (Extension-driven)
1. Show current task, time remaining, pace
2. At transitions: notify, prompt micro-habits, suggest next task
3. User marks tasks done, extension updates files
4. Smart suggestions: what fits in the gap until next anchor?

### Evening Ritual (AI-driven)
1. Review today.md results
2. Calculate metrics (throughput, habits, priority accuracy, estimate accuracy)
3. Archive to journal/
4. Reprioritize tasks.md for tomorrow
5. Surface patterns if notable

---

## File Formats

### `~/.morning-ritual/today.md`

```markdown
# Today: 2026-01-02

## Anchors (immovable)
- 10:35-11:00 | Meeting | 1:1 with Sarah
- 12:00-12:30 | Anchor | Lunch
- 14:00-15:00 | Meeting | Team standup
- 17:30-18:00 | Anchor | Dog walk

## Tasks (flexible, priority order)
- [x] 09:00 | Finish API refactor | @est(1h30m) @actual(1h15m) @priority(high) ✓
- [ ] Review PRs | @est(45m) @priority(medium)
- [ ] Prep Q1 roadmap | @est(2h) @priority(high)
- [ ] Reply to design feedback | @est(10m) @priority(low)
- [ ] Update ticket status | @est(5m) @priority(low)

## Habits Today
- [x] 09:00 transition: stretch, water
- [ ] 10:30 transition: stretch, water
- [ ] 11:00 transition: stretch, water, mindfulness
...

## Metrics
- Completed: 1/5 tasks
- Focus time: 1h15m / 5h available
- Habits: 1/8
- Estimate accuracy: +15m (ahead)
```

### `~/.morning-ritual/tasks.md`

```markdown
# Task Backlog

## High Priority
- [ ] Finish API refactor @est(1h30m) @project(backend)
- [ ] Prep Q1 roadmap presentation @est(2h) @project(leadership)

## Medium Priority
- [ ] Review PRs @est(45m) @project(team)
- [ ] Update onboarding docs @est(1h) @project(docs)

## Low Priority (Quick Wins)
- [ ] Reply to design feedback @est(10m)
- [ ] Update ticket status @est(5m)

## Waiting
- [ ] Deploy after QA sign-off @blocked(qa)
```

### `~/.morning-ritual/habits.md`

```markdown
# Habits

## Micro (at transitions)
- stretch
- water
- mindfulness (1 min)

## Anchors (fixed times)
- 08:00 | Morning walk with dogs | 30m
- 12:00 | Lunch | 30m
- 17:30 | Evening walk with dogs | 30m
- 18:30 | Workout | 45m
```

---

## Extension Components

### Status Bar

```
☀️ Review PRs | 38m until Meeting | Pace: ✓ on track
```

Or when behind:
```
⚠️ Prep Q1 roadmap | 1h12m until Lunch | Pace: -45m behind
```

- Shows current task
- Time until next anchor/meeting
- Pace indicator (on track, tight, behind)
- Click opens today.md

### Sidebar Panel

```
┌─────────────────────────────────────────┐
│  MORNING RITUAL           Thu Jan 2     │
├─────────────────────────────────────────┤
│  NOW: Review PRs                        │
│  ████████░░░░░░░░ 18m elapsed / 45m est │
│                                         │
│  ⏱ 38m until: 1:1 with Sarah            │
│                                         │
│  [✓ Done]  [⏸ Pause]  [→ Switch Task]   │
├─────────────────────────────────────────┤
│  PACE                                   │
│  ██████████████░░░░░░ 3h15m / 5h        │
│  ✓ On track (+15m buffer)               │
├─────────────────────────────────────────┤
│  TODAY'S TASKS                          │
│  ✓ Finish API refactor     1h15m        │
│  → Review PRs              18m/45m      │
│  ○ Prep Q1 roadmap         2h           │
│  ○ Reply to design         10m          │
│  ○ Update ticket status    5m           │
├─────────────────────────────────────────┤
│  HABITS  ██░░░░░░  1/8                  │
└─────────────────────────────────────────┘
```

Interactive elements:
- [✓ Done] - Mark current task complete, trigger transition
- [⏸ Pause] - Pause timer (for interruptions)
- [→ Switch Task] - Pick different task from list
- Task checkboxes - Mark any task done

### Notifications (Transitions)

```
┌─────────────────────────────────────────┐
│ ✓ Block Complete: API refactor          │
│                                         │
│ Next: Break (5m)                        │
│ → stretch, water, mindfulness           │
│                                         │
│ [Start Next]  [Snooze 5m]  [Skip]       │
└─────────────────────────────────────────┘
```

### Transition Logic

```
When task completes:
  current_time = now()
  next_anchor = find_next_anchor()
  gap = next_anchor.start - current_time

  if gap < 10 minutes:
    → "Short gap. Take a break, next: {anchor}"

  elif gap < 30 minutes:
    → Suggest quick wins only (tasks with @est < gap)
    → "25m free. Quick win? [Task A - 10m] [Task B - 5m] [Just break]"

  else:
    → Suggest next priority task that fits
    → "1h12m free. Next: [Task A - 2h] or [Task B - 45m]?"
```

### Pace Calculation

```
total_task_time = sum(remaining tasks @est)
remaining_available = sum(gaps between anchors until EOD)
buffer = remaining_available - total_task_time

if buffer > 0:
  "✓ On track (+{buffer} buffer)"
elif buffer > -30m:
  "⚠️ Tight (-{abs(buffer)} over)"
else:
  "🔴 Behind (-{abs(buffer)}) - reprioritize?"
```

---

## Cursor Prompts

### Morning Ritual Prompt

```markdown
# Morning Ritual - Generate Today's Plan

Read these files:
- ~/.morning-ritual/tasks.md (prioritized backlog)
- ~/.morning-ritual/habits.md (anchors + micro-habits)
- [Calendar source - Google Calendar API / .ics file / paste]

Today is {DATE}.

## Instructions:

1. **Pull anchors** from habits.md and calendar (meetings) into today's schedule
2. **Calculate gaps** between anchors - this is available focus time
3. **Assign tasks** from tasks.md to gaps:
   - High priority + complex (@est > 1h) → large gaps only
   - Low priority + quick (@est < 20m) → small gaps or end of day
   - Respect priority order, but fit to available time
4. **Insert transition breaks** (5 min) between blocks for micro-habits
5. **Calculate metrics baseline**:
   - Total focus time available
   - Tasks planned vs backlog
   - Expected completion time

## Output:

Update ~/.morning-ritual/today.md with:
- Anchors section (immovable)
- Tasks section (ordered for today, with time assignments if helpful)
- Habits section (transitions to track)
- Metrics section (zeros, ready for tracking)

## Check with me:
- If priority order conflicts with what fits, ask
- If total task time > available time, ask what to cut
- If calendar has conflicts, flag them
```

### Evening Ritual Prompt

```markdown
# Evening Ritual - Review & Prioritize Tomorrow

Read these files:
- ~/.morning-ritual/today.md (today's results)
- ~/.morning-ritual/tasks.md (backlog)
- [Tomorrow's calendar]

Today was {DATE}. Tomorrow is {TOMORROW}.

## Instructions:

1. **Capture today's results** from today.md:
   - Tasks completed vs planned
   - Actual time vs estimates (calculate accuracy)
   - Habits completed
   - Any notes/reflections I add

2. **Update tasks.md**:
   - Mark completed tasks done
   - Move incomplete tasks back (unless cancelled)
   - Update estimates if actuals were way off

3. **Show me today's metrics**:
   - Task throughput: X completed, Y added, net change
   - Habit rate: X/Y transitions
   - Priority accuracy: did I do high priority items or get pulled to low?
   - Estimate accuracy: total estimate vs actual

4. **Ask about tomorrow's priorities**:
   - Show me the backlog
   - Ask: "What's most important tomorrow?"
   - Reorder tasks.md based on my answer

5. **Archive today**:
   - Move today.md to ~/.morning-ritual/journal/{DATE}.md

## Output:
- Updated tasks.md (reprioritized)
- journal/{DATE}.md (archived day)
- Brief summary of patterns if notable (e.g., "You've underestimated tasks by 20% this week")
```

---

## Metrics Tracked

| Metric | Why It Matters |
|--------|----------------|
| **Task throughput** | Tasks completed, added, net change - sustainable pace? |
| **Habit completion** | Micro-habits hit vs skipped - are wellness habits happening? |
| **Priority accuracy** | % of high-priority tasks completed vs deferred to low-priority |
| **Estimate accuracy** | Total estimated vs actual time - improving time blindness? |

---

## Implementation Plan

### Tech Stack

- **Extension:** TypeScript, VSCode Extension API
- **Files:** Plain markdown, regex parsing
- **Calendar:** Google Calendar API or .ics file (later)

### Phases

**Phase 1: Core Loop (MVP)**
1. File parser - read today.md structure
2. Status bar - current task, time until next anchor, pace
3. Sidebar - task list with checkboxes, progress bars
4. Notifications - transition prompts with action buttons
5. File writer - update checkboxes, actual times

**Phase 2: Polish**
6. Habit tracking in sidebar
7. Better pace visualization
8. Task switching suggestions (what fits in gap)
9. Settings (notification preferences, file paths)

**Phase 3: Integration**
10. Calendar sync (Google/Outlook or .ics)
11. Cursor prompt templates as commands
12. Historical metrics view (read journal/ folder)

### Extension File Structure

```
morning-ritual/
├── src/
│   ├── extension.ts        # Entry point, activation
│   ├── parser.ts           # Parse today.md, tasks.md
│   ├── state.ts            # Current block, time tracking
│   ├── statusBar.ts        # Status bar item
│   ├── sidebar/
│   │   ├── provider.ts     # WebviewViewProvider
│   │   └── ui.html         # Sidebar markup
│   ├── notifications.ts    # Transition prompts
│   └── fileWriter.ts       # Update markdown files
├── package.json            # Extension manifest
└── README.md
```

---

## Research Sources

### Existing Tools Reviewed
- [Taskwarrior](https://taskwarrior.org/) - Task data model, JSON format, recurring tasks
- [todo.txt](https://github.com/todotxt/todo.txt) - Plain text format simplicity
- [Focus CLI](https://github.com/ayoisaiah/focus) - Pomodoro session tracking
- [Todo+ VSCode](https://marketplace.visualstudio.com/items?itemName=fabiospampinato.vscode-todo-plus) - Time estimates, status bar
- [Code Time](https://marketplace.visualstudio.com/items?itemName=softwaredotcom.swdc-vscode) - Calendar integration, flow mode

### ADHD & Productivity Research
- [Atomic Habits adaptations for ADHD](https://www.ttncoaching.com/blog/bad-productivity-advice) - Environment design, avoid streak guilt
- [Time blindness solutions](https://add.org/adhd-time-blindness/) - External scaffolding, visual timers
- [Executive function supports](https://gemmaortwerth.com/2025/04/26/time-blindness-and-task-paralysis-practical-tools-for-managing-adhd-without-shame/)

### VSCode Extension Development
- [Webview API](https://code.visualstudio.com/api/extension-guides/webview)
- [Status Bar API](https://code.visualstudio.com/api/ux-guidelines/status-bar)
- [Notifications API](https://code.visualstudio.com/api/ux-guidelines/notifications)
