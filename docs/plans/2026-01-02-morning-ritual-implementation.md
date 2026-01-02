# Morning Ritual Extension - Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Build a VSCode extension that reads markdown files, displays current task/pace in status bar and sidebar, and notifies at task transitions.

**Architecture:** File watcher monitors `~/.morning-ritual/today.md`, parser extracts schedule data, state manager tracks current block and timing, UI components (status bar + sidebar webview) display state, file writer updates checkboxes when user marks tasks done.

**Tech Stack:** TypeScript, VSCode Extension API (StatusBarItem, WebviewViewProvider, FileSystemWatcher, showInformationMessage), esbuild bundler, Mocha for testing.

---

## Task 1: Scaffold Extension Project

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `.vscodeignore`
- Create: `src/extension.ts`
- Create: `.vscode/launch.json`
- Create: `esbuild.js`

**Step 1: Initialize npm project**

Run:
```bash
cd /home/ryan/morning-ritual && npm init -y
```
Expected: `package.json` created

**Step 2: Install dependencies**

Run:
```bash
npm install -D typescript @types/vscode @types/node esbuild @vscode/test-cli @vscode/test-electron
```
Expected: `node_modules/` created, dependencies in package.json

**Step 3: Create package.json with extension manifest**

Replace `package.json` with:
```json
{
  "name": "morning-ritual",
  "displayName": "Morning Ritual",
  "description": "ADHD-friendly daily productivity system",
  "version": "0.1.0",
  "publisher": "local",
  "engines": {
    "vscode": "^1.85.0"
  },
  "categories": ["Other"],
  "activationEvents": ["onStartupFinished"],
  "main": "./out/extension.js",
  "contributes": {
    "commands": [
      {
        "command": "morningRitual.markDone",
        "title": "Morning Ritual: Mark Current Task Done"
      },
      {
        "command": "morningRitual.openToday",
        "title": "Morning Ritual: Open Today's Plan"
      }
    ],
    "viewsContainers": {
      "activitybar": [
        {
          "id": "morning-ritual",
          "title": "Morning Ritual",
          "icon": "$(calendar)"
        }
      ]
    },
    "views": {
      "morning-ritual": [
        {
          "type": "webview",
          "id": "morningRitual.sidebar",
          "name": "Today"
        }
      ]
    },
    "configuration": {
      "title": "Morning Ritual",
      "properties": {
        "morningRitual.dataPath": {
          "type": "string",
          "default": "~/.morning-ritual",
          "description": "Path to Morning Ritual data directory"
        }
      }
    }
  },
  "scripts": {
    "compile": "node esbuild.js",
    "watch": "node esbuild.js --watch",
    "test": "vscode-test",
    "package": "vsce package"
  },
  "devDependencies": {
    "@types/node": "^20.0.0",
    "@types/vscode": "^1.85.0",
    "@vscode/test-cli": "^0.0.4",
    "@vscode/test-electron": "^2.3.8",
    "esbuild": "^0.19.0",
    "typescript": "^5.3.0"
  }
}
```

**Step 4: Create tsconfig.json**

Create `tsconfig.json`:
```json
{
  "compilerOptions": {
    "module": "commonjs",
    "target": "ES2022",
    "lib": ["ES2022"],
    "outDir": "out",
    "rootDir": "src",
    "sourceMap": true,
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "declaration": true
  },
  "include": ["src/**/*"],
  "exclude": ["node_modules", "out"]
}
```

**Step 5: Create esbuild.js**

Create `esbuild.js`:
```javascript
const esbuild = require('esbuild');

const watch = process.argv.includes('--watch');

async function build() {
  const ctx = await esbuild.context({
    entryPoints: ['src/extension.ts'],
    bundle: true,
    outfile: 'out/extension.js',
    external: ['vscode'],
    format: 'cjs',
    platform: 'node',
    sourcemap: true,
  });

  if (watch) {
    await ctx.watch();
    console.log('Watching for changes...');
  } else {
    await ctx.rebuild();
    await ctx.dispose();
  }
}

build().catch(() => process.exit(1));
```

**Step 6: Create .vscodeignore**

Create `.vscodeignore`:
```
.vscode/**
src/**
node_modules/**
.gitignore
esbuild.js
tsconfig.json
*.md
```

**Step 7: Create launch.json for debugging**

Create `.vscode/launch.json`:
```json
{
  "version": "0.2.0",
  "configurations": [
    {
      "name": "Run Extension",
      "type": "extensionHost",
      "request": "launch",
      "args": ["--extensionDevelopmentPath=${workspaceFolder}"],
      "outFiles": ["${workspaceFolder}/out/**/*.js"],
      "preLaunchTask": "${defaultBuildTask}"
    }
  ]
}
```

Create `.vscode/tasks.json`:
```json
{
  "version": "2.0.0",
  "tasks": [
    {
      "label": "watch",
      "type": "npm",
      "script": "watch",
      "problemMatcher": "$esbuild-watch",
      "isBackground": true,
      "group": {
        "kind": "build",
        "isDefault": true
      }
    }
  ]
}
```

**Step 8: Create minimal extension.ts**

Create `src/extension.ts`:
```typescript
import * as vscode from 'vscode';

export function activate(context: vscode.ExtensionContext) {
  console.log('Morning Ritual extension activated');

  // Register a simple command to verify extension works
  const disposable = vscode.commands.registerCommand('morningRitual.openToday', () => {
    vscode.window.showInformationMessage('Morning Ritual: Extension is working!');
  });

  context.subscriptions.push(disposable);
}

export function deactivate() {}
```

**Step 9: Build and verify**

Run:
```bash
npm run compile
```
Expected: `out/extension.js` created without errors

**Step 10: Commit scaffold**

Run:
```bash
git add -A && git commit -m "feat: scaffold VSCode extension project

- package.json with extension manifest
- TypeScript config
- esbuild bundler setup
- Debug launch configuration
- Minimal extension entry point"
```

---

## Task 2: Parser - Parse today.md Structure

**Files:**
- Create: `src/parser.ts`
- Create: `src/types.ts`
- Create: `src/test/parser.test.ts`

**Step 1: Create types.ts with data models**

Create `src/types.ts`:
```typescript
export interface TimeRange {
  start: Date;
  end: Date;
}

export interface Anchor {
  time: TimeRange;
  type: 'meeting' | 'anchor';
  title: string;
}

export interface Task {
  id: string;
  title: string;
  completed: boolean;
  priority: 'high' | 'medium' | 'low';
  estimateMinutes: number;
  actualMinutes?: number;
  startedAt?: Date;
}

export interface Habit {
  time: string; // "09:00"
  items: string[];
  completed: boolean;
}

export interface Metrics {
  tasksCompleted: number;
  tasksTotal: number;
  focusTimeMinutes: number;
  focusTimePlannedMinutes: number;
  habitsCompleted: number;
  habitsTotal: number;
  estimateAccuracyMinutes: number;
}

export interface DayPlan {
  date: Date;
  anchors: Anchor[];
  tasks: Task[];
  habits: Habit[];
  metrics: Metrics;
  activeTaskId?: string;
}
```

**Step 2: Write failing test for parseTimeRange**

Create `src/test/parser.test.ts`:
```typescript
import * as assert from 'assert';
import { parseTimeRange, parseAnchor, parseTask, parseTodayMd } from '../parser';

suite('Parser Tests', () => {
  suite('parseTimeRange', () => {
    test('parses HH:MM-HH:MM format', () => {
      const today = new Date('2026-01-02');
      const result = parseTimeRange('10:35-11:00', today);

      assert.strictEqual(result.start.getHours(), 10);
      assert.strictEqual(result.start.getMinutes(), 35);
      assert.strictEqual(result.end.getHours(), 11);
      assert.strictEqual(result.end.getMinutes(), 0);
    });
  });
});
```

**Step 3: Run test to verify it fails**

Run:
```bash
npm run compile && npx vscode-test --label unit 2>/dev/null || echo "Test failed as expected - parser not implemented"
```
Expected: Compilation error or test failure (parseTimeRange not defined)

**Step 4: Create parser.ts with parseTimeRange**

Create `src/parser.ts`:
```typescript
import { TimeRange, Anchor, Task, Habit, Metrics, DayPlan } from './types';

export function parseTimeRange(timeStr: string, baseDate: Date): TimeRange {
  const match = timeStr.match(/(\d{2}):(\d{2})-(\d{2}):(\d{2})/);
  if (!match) {
    throw new Error(`Invalid time range format: ${timeStr}`);
  }

  const [, startHour, startMin, endHour, endMin] = match;

  const start = new Date(baseDate);
  start.setHours(parseInt(startHour), parseInt(startMin), 0, 0);

  const end = new Date(baseDate);
  end.setHours(parseInt(endHour), parseInt(endMin), 0, 0);

  return { start, end };
}
```

**Step 5: Run test to verify it passes**

Run:
```bash
npm run compile
```
Expected: Compiles (test infrastructure setup needed - we'll verify manually for now)

**Step 6: Add parseAnchor function**

Add to `src/parser.ts`:
```typescript
export function parseAnchor(line: string, baseDate: Date): Anchor | null {
  // Format: - 10:35-11:00 | Meeting | 1:1 with Sarah
  const match = line.match(/^-\s+(\d{2}:\d{2}-\d{2}:\d{2})\s+\|\s+(Meeting|Anchor)\s+\|\s+(.+)$/);
  if (!match) {
    return null;
  }

  const [, timeStr, typeStr, title] = match;
  const time = parseTimeRange(timeStr, baseDate);
  const type = typeStr.toLowerCase() as 'meeting' | 'anchor';

  return { time, type, title: title.trim() };
}
```

**Step 7: Add parseTask function**

Add to `src/parser.ts`:
```typescript
export function parseTask(line: string): Task | null {
  // Format: - [x] 09:00 | Finish API refactor | @est(1h30m) @actual(1h15m) @priority(high) ✓
  // Or: - [ ] Review PRs | @est(45m) @priority(medium)
  const checkboxMatch = line.match(/^-\s+\[([ x])\]/);
  if (!checkboxMatch) {
    return null;
  }

  const completed = checkboxMatch[1] === 'x';
  const rest = line.slice(checkboxMatch[0].length).trim();

  // Extract title (everything before @ tags or end)
  const titleMatch = rest.match(/^(?:\d{2}:\d{2}\s+\|\s+)?([^@]+)/);
  const title = titleMatch ? titleMatch[1].replace(/\|/g, '').trim().replace(/\s*✓$/, '') : rest;

  // Extract estimate
  const estMatch = rest.match(/@est\((\d+)([hm])(?:(\d+)m)?\)/);
  let estimateMinutes = 30; // default
  if (estMatch) {
    const [, num1, unit1, num2] = estMatch;
    if (unit1 === 'h') {
      estimateMinutes = parseInt(num1) * 60 + (num2 ? parseInt(num2) : 0);
    } else {
      estimateMinutes = parseInt(num1);
    }
  }

  // Extract actual
  const actualMatch = rest.match(/@actual\((\d+)([hm])(?:(\d+)m)?\)/);
  let actualMinutes: number | undefined;
  if (actualMatch) {
    const [, num1, unit1, num2] = actualMatch;
    if (unit1 === 'h') {
      actualMinutes = parseInt(num1) * 60 + (num2 ? parseInt(num2) : 0);
    } else {
      actualMinutes = parseInt(num1);
    }
  }

  // Extract priority
  const priorityMatch = rest.match(/@priority\((high|medium|low)\)/);
  const priority = (priorityMatch?.[1] || 'medium') as 'high' | 'medium' | 'low';

  // Generate ID from title
  const id = title.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '').slice(0, 30);

  return { id, title, completed, priority, estimateMinutes, actualMinutes };
}
```

**Step 8: Add parseHabit function**

Add to `src/parser.ts`:
```typescript
export function parseHabit(line: string): Habit | null {
  // Format: - [x] 09:00 transition: stretch, water
  const match = line.match(/^-\s+\[([ x])\]\s+(\d{2}:\d{2})\s+transition:\s+(.+)$/);
  if (!match) {
    return null;
  }

  const [, checkbox, time, itemsStr] = match;
  const completed = checkbox === 'x';
  const items = itemsStr.split(',').map(s => s.trim());

  return { time, items, completed };
}
```

**Step 9: Add parseMetrics function**

Add to `src/parser.ts`:
```typescript
export function parseMetrics(lines: string[]): Metrics {
  const metrics: Metrics = {
    tasksCompleted: 0,
    tasksTotal: 0,
    focusTimeMinutes: 0,
    focusTimePlannedMinutes: 0,
    habitsCompleted: 0,
    habitsTotal: 0,
    estimateAccuracyMinutes: 0,
  };

  for (const line of lines) {
    // - Completed: 1/5 tasks
    const completedMatch = line.match(/Completed:\s+(\d+)\/(\d+)/);
    if (completedMatch) {
      metrics.tasksCompleted = parseInt(completedMatch[1]);
      metrics.tasksTotal = parseInt(completedMatch[2]);
    }

    // - Focus time: 1h15m / 5h available
    const focusMatch = line.match(/Focus time:\s+(\d+)h?(\d*)m?\s*\/\s*(\d+)h/);
    if (focusMatch) {
      const [, hours, mins, planned] = focusMatch;
      metrics.focusTimeMinutes = parseInt(hours) * 60 + (mins ? parseInt(mins) : 0);
      metrics.focusTimePlannedMinutes = parseInt(planned) * 60;
    }

    // - Habits: 1/8
    const habitsMatch = line.match(/Habits:\s+(\d+)\/(\d+)/);
    if (habitsMatch) {
      metrics.habitsCompleted = parseInt(habitsMatch[1]);
      metrics.habitsTotal = parseInt(habitsMatch[2]);
    }

    // - Estimate accuracy: +15m (ahead) or -20m (behind)
    const accuracyMatch = line.match(/Estimate accuracy:\s+([+-]?\d+)m/);
    if (accuracyMatch) {
      metrics.estimateAccuracyMinutes = parseInt(accuracyMatch[1]);
    }
  }

  return metrics;
}
```

**Step 10: Add main parseTodayMd function**

Add to `src/parser.ts`:
```typescript
export function parseTodayMd(content: string): DayPlan {
  const lines = content.split('\n');

  // Parse date from header: # Today: 2026-01-02
  const dateMatch = lines[0]?.match(/# Today:\s+(\d{4}-\d{2}-\d{2})/);
  const date = dateMatch ? new Date(dateMatch[1]) : new Date();

  const anchors: Anchor[] = [];
  const tasks: Task[] = [];
  const habits: Habit[] = [];
  let currentSection = '';
  const metricsLines: string[] = [];

  for (const line of lines) {
    // Track sections
    if (line.startsWith('## Anchors')) {
      currentSection = 'anchors';
      continue;
    } else if (line.startsWith('## Tasks')) {
      currentSection = 'tasks';
      continue;
    } else if (line.startsWith('## Habits')) {
      currentSection = 'habits';
      continue;
    } else if (line.startsWith('## Metrics')) {
      currentSection = 'metrics';
      continue;
    } else if (line.startsWith('## ')) {
      currentSection = '';
      continue;
    }

    // Parse based on section
    if (currentSection === 'anchors') {
      const anchor = parseAnchor(line, date);
      if (anchor) anchors.push(anchor);
    } else if (currentSection === 'tasks') {
      const task = parseTask(line);
      if (task) tasks.push(task);
    } else if (currentSection === 'habits') {
      const habit = parseHabit(line);
      if (habit) habits.push(habit);
    } else if (currentSection === 'metrics') {
      metricsLines.push(line);
    }
  }

  const metrics = parseMetrics(metricsLines);

  // Find active task (first incomplete task)
  const activeTask = tasks.find(t => !t.completed);

  return {
    date,
    anchors,
    tasks,
    habits,
    metrics,
    activeTaskId: activeTask?.id,
  };
}
```

**Step 11: Commit parser**

Run:
```bash
git add -A && git commit -m "feat: add markdown parser for today.md

- parseTimeRange, parseAnchor, parseTask, parseHabit, parseMetrics
- parseTodayMd combines all parsers
- Type definitions for DayPlan, Task, Anchor, Habit, Metrics"
```

---

## Task 3: State Manager - Track Current Block and Timing

**Files:**
- Create: `src/state.ts`

**Step 1: Create state.ts with StateManager class**

Create `src/state.ts`:
```typescript
import * as vscode from 'vscode';
import { DayPlan, Task, Anchor } from './types';
import { parseTodayMd } from './parser';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';

export interface CurrentState {
  dayPlan: DayPlan | null;
  currentTask: Task | null;
  nextAnchor: Anchor | null;
  minutesUntilAnchor: number;
  paceStatus: 'on-track' | 'tight' | 'behind';
  paceBufferMinutes: number;
  taskElapsedMinutes: number;
}

export class StateManager {
  private dayPlan: DayPlan | null = null;
  private taskStartTime: Date | null = null;
  private fileWatcher: vscode.FileSystemWatcher | null = null;
  private updateInterval: NodeJS.Timeout | null = null;

  private _onStateChange = new vscode.EventEmitter<CurrentState>();
  public readonly onStateChange = this._onStateChange.event;

  constructor(private readonly dataPath: string) {}

  public async initialize(): Promise<void> {
    await this.loadTodayFile();
    this.setupFileWatcher();
    this.startUpdateLoop();
  }

  public dispose(): void {
    this.fileWatcher?.dispose();
    if (this.updateInterval) {
      clearInterval(this.updateInterval);
    }
    this._onStateChange.dispose();
  }

  private getDataPath(): string {
    const expandedPath = this.dataPath.replace(/^~/, os.homedir());
    return expandedPath;
  }

  private getTodayFilePath(): string {
    return path.join(this.getDataPath(), 'today.md');
  }

  private async loadTodayFile(): Promise<void> {
    const filePath = this.getTodayFilePath();
    try {
      const content = await fs.promises.readFile(filePath, 'utf-8');
      this.dayPlan = parseTodayMd(content);

      // Set task start time if there's an active task
      if (this.dayPlan.activeTaskId && !this.taskStartTime) {
        this.taskStartTime = new Date();
      }

      this.emitState();
    } catch (error) {
      console.log('Morning Ritual: today.md not found or unreadable');
      this.dayPlan = null;
      this.emitState();
    }
  }

  private setupFileWatcher(): void {
    const pattern = new vscode.RelativePattern(
      vscode.Uri.file(this.getDataPath()),
      'today.md'
    );

    this.fileWatcher = vscode.workspace.createFileSystemWatcher(pattern);
    this.fileWatcher.onDidChange(() => this.loadTodayFile());
    this.fileWatcher.onDidCreate(() => this.loadTodayFile());
    this.fileWatcher.onDidDelete(() => {
      this.dayPlan = null;
      this.emitState();
    });
  }

  private startUpdateLoop(): void {
    // Update every minute to refresh timing
    this.updateInterval = setInterval(() => {
      this.emitState();
    }, 60000);
  }

  public getCurrentState(): CurrentState {
    const now = new Date();

    if (!this.dayPlan) {
      return {
        dayPlan: null,
        currentTask: null,
        nextAnchor: null,
        minutesUntilAnchor: 0,
        paceStatus: 'on-track',
        paceBufferMinutes: 0,
        taskElapsedMinutes: 0,
      };
    }

    const currentTask = this.dayPlan.tasks.find(t => t.id === this.dayPlan!.activeTaskId) || null;
    const nextAnchor = this.findNextAnchor(now);
    const minutesUntilAnchor = nextAnchor
      ? Math.round((nextAnchor.time.start.getTime() - now.getTime()) / 60000)
      : 0;

    const { paceStatus, paceBufferMinutes } = this.calculatePace(now);

    const taskElapsedMinutes = this.taskStartTime
      ? Math.round((now.getTime() - this.taskStartTime.getTime()) / 60000)
      : 0;

    return {
      dayPlan: this.dayPlan,
      currentTask,
      nextAnchor,
      minutesUntilAnchor,
      paceStatus,
      paceBufferMinutes,
      taskElapsedMinutes,
    };
  }

  private findNextAnchor(now: Date): Anchor | null {
    if (!this.dayPlan) return null;

    return this.dayPlan.anchors.find(a => a.time.start > now) || null;
  }

  private calculatePace(now: Date): { paceStatus: 'on-track' | 'tight' | 'behind'; paceBufferMinutes: number } {
    if (!this.dayPlan) {
      return { paceStatus: 'on-track', paceBufferMinutes: 0 };
    }

    // Sum remaining task estimates
    const remainingTaskMinutes = this.dayPlan.tasks
      .filter(t => !t.completed)
      .reduce((sum, t) => sum + t.estimateMinutes, 0);

    // Calculate remaining available time (gaps between anchors)
    const remainingAvailableMinutes = this.calculateRemainingAvailable(now);

    const buffer = remainingAvailableMinutes - remainingTaskMinutes;

    if (buffer >= 0) {
      return { paceStatus: 'on-track', paceBufferMinutes: buffer };
    } else if (buffer >= -30) {
      return { paceStatus: 'tight', paceBufferMinutes: buffer };
    } else {
      return { paceStatus: 'behind', paceBufferMinutes: buffer };
    }
  }

  private calculateRemainingAvailable(now: Date): number {
    if (!this.dayPlan) return 0;

    const endOfDay = new Date(now);
    endOfDay.setHours(18, 0, 0, 0); // Assume 6pm end

    let availableMinutes = 0;
    let currentTime = now;

    // Sort anchors by start time
    const sortedAnchors = [...this.dayPlan.anchors].sort(
      (a, b) => a.time.start.getTime() - b.time.start.getTime()
    );

    for (const anchor of sortedAnchors) {
      if (anchor.time.end < now) continue; // Skip past anchors

      // Gap before this anchor
      if (anchor.time.start > currentTime) {
        const gapMinutes = Math.round((anchor.time.start.getTime() - currentTime.getTime()) / 60000);
        availableMinutes += gapMinutes;
      }

      currentTime = anchor.time.end > now ? anchor.time.end : now;
    }

    // Gap after last anchor until end of day
    if (currentTime < endOfDay) {
      availableMinutes += Math.round((endOfDay.getTime() - currentTime.getTime()) / 60000);
    }

    return availableMinutes;
  }

  private emitState(): void {
    this._onStateChange.fire(this.getCurrentState());
  }

  public async markTaskDone(taskId: string): Promise<void> {
    if (!this.dayPlan) return;

    const task = this.dayPlan.tasks.find(t => t.id === taskId);
    if (!task) return;

    // Calculate actual time
    const actualMinutes = this.taskStartTime
      ? Math.round((new Date().getTime() - this.taskStartTime.getTime()) / 60000)
      : task.estimateMinutes;

    // Update file
    await this.updateTaskInFile(taskId, true, actualMinutes);

    // Reset task timer and move to next task
    this.taskStartTime = new Date();
    await this.loadTodayFile();
  }

  public async startTask(taskId: string): Promise<void> {
    if (!this.dayPlan) return;

    this.dayPlan.activeTaskId = taskId;
    this.taskStartTime = new Date();
    this.emitState();
  }

  private async updateTaskInFile(taskId: string, completed: boolean, actualMinutes: number): Promise<void> {
    const filePath = this.getTodayFilePath();

    try {
      let content = await fs.promises.readFile(filePath, 'utf-8');
      const lines = content.split('\n');

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        // Find the task line by matching the ID in the title
        if (line.includes('- [ ]') || line.includes('- [x]')) {
          const task = (await import('./parser')).parseTask(line);
          if (task && task.id === taskId) {
            // Update checkbox
            let newLine = line.replace('- [ ]', '- [x]');

            // Add or update @actual tag
            if (newLine.includes('@actual(')) {
              newLine = newLine.replace(/@actual\([^)]+\)/, `@actual(${actualMinutes}m)`);
            } else {
              newLine = newLine.replace(/(\s*✓?\s*)$/, ` @actual(${actualMinutes}m) ✓`);
            }

            lines[i] = newLine;
            break;
          }
        }
      }

      // Update metrics
      const tasksCompleted = lines.filter(l => l.match(/^-\s+\[x\]/) && !l.includes('transition')).length;
      const tasksTotal = lines.filter(l => l.match(/^-\s+\[[ x]\]/) && !l.includes('transition')).length;

      for (let i = 0; i < lines.length; i++) {
        if (lines[i].includes('Completed:')) {
          lines[i] = `- Completed: ${tasksCompleted}/${tasksTotal} tasks`;
        }
      }

      await fs.promises.writeFile(filePath, lines.join('\n'), 'utf-8');
    } catch (error) {
      console.error('Failed to update task in file:', error);
    }
  }
}
```

**Step 2: Commit state manager**

Run:
```bash
git add -A && git commit -m "feat: add StateManager for tracking current state

- File watching with FileSystemWatcher
- Current task tracking with elapsed time
- Next anchor detection
- Pace calculation (on-track/tight/behind)
- Task completion with file updates
- Event emitter for state changes"
```

---

## Task 4: Status Bar - Display Current Task and Pace

**Files:**
- Create: `src/statusBar.ts`
- Modify: `src/extension.ts`

**Step 1: Create statusBar.ts**

Create `src/statusBar.ts`:
```typescript
import * as vscode from 'vscode';
import { CurrentState } from './state';

export class StatusBarManager {
  private statusBarItem: vscode.StatusBarItem;

  constructor() {
    this.statusBarItem = vscode.window.createStatusBarItem(
      vscode.StatusBarAlignment.Left,
      100
    );
    this.statusBarItem.command = 'morningRitual.openToday';
    this.statusBarItem.show();
  }

  public update(state: CurrentState): void {
    if (!state.dayPlan || !state.currentTask) {
      this.statusBarItem.text = '$(calendar) Morning Ritual: No plan loaded';
      this.statusBarItem.tooltip = 'Click to open today.md';
      return;
    }

    const taskName = this.truncate(state.currentTask.title, 25);
    const timeUntil = this.formatMinutes(state.minutesUntilAnchor);
    const nextName = state.nextAnchor?.title || 'EOD';
    const paceIcon = this.getPaceIcon(state.paceStatus);
    const paceText = this.getPaceText(state.paceStatus, state.paceBufferMinutes);

    this.statusBarItem.text = `${paceIcon} ${taskName} | ${timeUntil} until ${nextName} | ${paceText}`;

    this.statusBarItem.tooltip = new vscode.MarkdownString(
      `**Current Task:** ${state.currentTask.title}\n\n` +
      `**Elapsed:** ${state.taskElapsedMinutes}m / ${state.currentTask.estimateMinutes}m est\n\n` +
      `**Next:** ${state.nextAnchor?.title || 'End of day'} in ${timeUntil}\n\n` +
      `**Pace:** ${paceText}\n\n` +
      `_Click to open today.md_`
    );

    // Color based on pace
    this.statusBarItem.backgroundColor = this.getPaceBackground(state.paceStatus);
  }

  private truncate(str: string, maxLen: number): string {
    return str.length > maxLen ? str.slice(0, maxLen - 1) + '…' : str;
  }

  private formatMinutes(minutes: number): string {
    if (minutes < 60) {
      return `${minutes}m`;
    }
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return mins > 0 ? `${hours}h${mins}m` : `${hours}h`;
  }

  private getPaceIcon(status: 'on-track' | 'tight' | 'behind'): string {
    switch (status) {
      case 'on-track': return '$(check)';
      case 'tight': return '$(warning)';
      case 'behind': return '$(error)';
    }
  }

  private getPaceText(status: 'on-track' | 'tight' | 'behind', buffer: number): string {
    const absBuffer = Math.abs(buffer);
    const formatted = this.formatMinutes(absBuffer);

    switch (status) {
      case 'on-track': return `+${formatted} buffer`;
      case 'tight': return `-${formatted} tight`;
      case 'behind': return `-${formatted} behind`;
    }
  }

  private getPaceBackground(status: 'on-track' | 'tight' | 'behind'): vscode.ThemeColor | undefined {
    switch (status) {
      case 'on-track': return undefined;
      case 'tight': return new vscode.ThemeColor('statusBarItem.warningBackground');
      case 'behind': return new vscode.ThemeColor('statusBarItem.errorBackground');
    }
  }

  public dispose(): void {
    this.statusBarItem.dispose();
  }
}
```

**Step 2: Update extension.ts to use StatusBarManager and StateManager**

Replace `src/extension.ts`:
```typescript
import * as vscode from 'vscode';
import * as os from 'os';
import * as path from 'path';
import { StateManager } from './state';
import { StatusBarManager } from './statusBar';

let stateManager: StateManager | undefined;
let statusBarManager: StatusBarManager | undefined;

export async function activate(context: vscode.ExtensionContext) {
  console.log('Morning Ritual extension activating...');

  // Get data path from settings
  const config = vscode.workspace.getConfiguration('morningRitual');
  const dataPath = config.get<string>('dataPath') || '~/.morning-ritual';
  const expandedPath = dataPath.replace(/^~/, os.homedir());

  // Initialize managers
  stateManager = new StateManager(dataPath);
  statusBarManager = new StatusBarManager();

  // Connect state changes to status bar
  stateManager.onStateChange(state => {
    statusBarManager?.update(state);
  });

  // Initialize state manager (loads file, sets up watcher)
  await stateManager.initialize();

  // Register commands
  const openTodayCmd = vscode.commands.registerCommand('morningRitual.openToday', async () => {
    const filePath = path.join(expandedPath, 'today.md');
    try {
      const doc = await vscode.workspace.openTextDocument(filePath);
      await vscode.window.showTextDocument(doc);
    } catch {
      vscode.window.showWarningMessage('Morning Ritual: today.md not found. Run your morning ritual prompt first!');
    }
  });

  const markDoneCmd = vscode.commands.registerCommand('morningRitual.markDone', async () => {
    const state = stateManager?.getCurrentState();
    if (state?.currentTask) {
      await stateManager?.markTaskDone(state.currentTask.id);
      vscode.window.showInformationMessage(`✓ Completed: ${state.currentTask.title}`);
    } else {
      vscode.window.showWarningMessage('No active task to mark done');
    }
  });

  context.subscriptions.push(openTodayCmd, markDoneCmd);

  console.log('Morning Ritual extension activated');
}

export function deactivate() {
  stateManager?.dispose();
  statusBarManager?.dispose();
}
```

**Step 3: Build and verify**

Run:
```bash
npm run compile
```
Expected: Compiles without errors

**Step 4: Commit status bar**

Run:
```bash
git add -A && git commit -m "feat: add status bar with current task and pace

- StatusBarManager displays task, time until anchor, pace
- Color-coded pace indicator (green/yellow/red)
- Tooltip with detailed info
- Click to open today.md
- Integration with StateManager events"
```

---

## Task 5: Sidebar Webview - Interactive Task Panel

**Files:**
- Create: `src/sidebar/provider.ts`
- Create: `src/sidebar/getHtml.ts`
- Modify: `src/extension.ts`

**Step 1: Create getHtml.ts for sidebar HTML generation**

Create `src/sidebar/getHtml.ts`:
```typescript
import * as vscode from 'vscode';
import { CurrentState } from '../state';

export function getSidebarHtml(webview: vscode.Webview, state: CurrentState, nonce: string): string {
  const { dayPlan, currentTask, nextAnchor, minutesUntilAnchor, paceStatus, paceBufferMinutes, taskElapsedMinutes } = state;

  if (!dayPlan) {
    return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}';">
  <style>${getStyles()}</style>
</head>
<body>
  <div class="container">
    <h2>Morning Ritual</h2>
    <p class="muted">No plan loaded. Run your morning ritual prompt to generate today.md</p>
  </div>
</body>
</html>`;
  }

  const dateStr = dayPlan.date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

  const tasksHtml = dayPlan.tasks.map(task => {
    const isActive = task.id === dayPlan.activeTaskId;
    const statusIcon = task.completed ? '✓' : (isActive ? '→' : '○');
    const statusClass = task.completed ? 'completed' : (isActive ? 'active' : 'pending');
    const timeDisplay = task.completed && task.actualMinutes
      ? `${task.actualMinutes}m`
      : (isActive ? `${taskElapsedMinutes}m/${task.estimateMinutes}m` : `${task.estimateMinutes}m`);

    return `
      <div class="task ${statusClass}" data-task-id="${task.id}">
        <span class="status-icon">${statusIcon}</span>
        <span class="task-title">${task.title}</span>
        <span class="task-time">${timeDisplay}</span>
      </div>`;
  }).join('');

  const pacePercent = Math.min(100, Math.max(0,
    (dayPlan.metrics.focusTimeMinutes / Math.max(1, dayPlan.metrics.focusTimePlannedMinutes)) * 100
  ));

  const paceIcon = paceStatus === 'on-track' ? '✓' : (paceStatus === 'tight' ? '⚠' : '🔴');
  const paceText = `${paceIcon} ${paceStatus === 'on-track' ? 'On track' : paceStatus === 'tight' ? 'Tight' : 'Behind'} (${paceBufferMinutes >= 0 ? '+' : ''}${paceBufferMinutes}m)`;

  const habitsPercent = (dayPlan.metrics.habitsCompleted / Math.max(1, dayPlan.metrics.habitsTotal)) * 100;

  const currentTaskHtml = currentTask ? `
    <div class="current-task-section">
      <div class="section-title">NOW: ${currentTask.title}</div>
      <div class="progress-bar">
        <div class="progress-fill" style="width: ${Math.min(100, (taskElapsedMinutes / currentTask.estimateMinutes) * 100)}%"></div>
      </div>
      <div class="progress-label">${taskElapsedMinutes}m elapsed / ${currentTask.estimateMinutes}m est</div>
      ${nextAnchor ? `<div class="next-anchor">⏱ ${minutesUntilAnchor}m until: ${nextAnchor.title}</div>` : ''}
      <div class="action-buttons">
        <button class="btn btn-primary" onclick="markDone()">✓ Done</button>
        <button class="btn btn-secondary" onclick="switchTask()">→ Switch</button>
      </div>
    </div>
  ` : '<div class="muted">No active task</div>';

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}';">
  <style>${getStyles()}</style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h2>MORNING RITUAL</h2>
      <span class="date">${dateStr}</span>
    </div>

    ${currentTaskHtml}

    <div class="section">
      <div class="section-title">PACE</div>
      <div class="progress-bar">
        <div class="progress-fill pace-${paceStatus}" style="width: ${pacePercent}%"></div>
      </div>
      <div class="progress-label">${paceText}</div>
    </div>

    <div class="section">
      <div class="section-title">TODAY'S TASKS</div>
      <div class="task-list">
        ${tasksHtml}
      </div>
    </div>

    <div class="section">
      <div class="section-title">HABITS</div>
      <div class="progress-bar">
        <div class="progress-fill" style="width: ${habitsPercent}%"></div>
      </div>
      <div class="progress-label">${dayPlan.metrics.habitsCompleted}/${dayPlan.metrics.habitsTotal}</div>
    </div>
  </div>

  <script nonce="${nonce}">
    const vscode = acquireVsCodeApi();

    function markDone() {
      vscode.postMessage({ command: 'markDone' });
    }

    function switchTask() {
      vscode.postMessage({ command: 'switchTask' });
    }

    document.querySelectorAll('.task.pending').forEach(el => {
      el.addEventListener('click', () => {
        const taskId = el.dataset.taskId;
        vscode.postMessage({ command: 'startTask', taskId });
      });
    });
  </script>
</body>
</html>`;
}

function getStyles(): string {
  return `
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: var(--vscode-font-family);
      font-size: var(--vscode-font-size);
      color: var(--vscode-foreground);
      background: var(--vscode-sideBar-background);
      padding: 12px;
    }
    .container { display: flex; flex-direction: column; gap: 16px; }
    .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid var(--vscode-panel-border); padding-bottom: 8px; }
    h2 { font-size: 12px; font-weight: 600; letter-spacing: 0.5px; }
    .date { font-size: 11px; color: var(--vscode-descriptionForeground); }
    .section { }
    .section-title { font-size: 11px; font-weight: 600; letter-spacing: 0.3px; margin-bottom: 8px; color: var(--vscode-descriptionForeground); }
    .muted { color: var(--vscode-descriptionForeground); font-style: italic; }

    .current-task-section { background: var(--vscode-editor-background); padding: 12px; border-radius: 4px; }
    .progress-bar { height: 6px; background: var(--vscode-progressBar-background); border-radius: 3px; overflow: hidden; margin: 8px 0; }
    .progress-fill { height: 100%; background: var(--vscode-progressBar-background); background: var(--vscode-button-background); transition: width 0.3s; }
    .progress-fill.pace-on-track { background: var(--vscode-testing-iconPassed); }
    .progress-fill.pace-tight { background: var(--vscode-editorWarning-foreground); }
    .progress-fill.pace-behind { background: var(--vscode-editorError-foreground); }
    .progress-label { font-size: 11px; color: var(--vscode-descriptionForeground); }
    .next-anchor { font-size: 12px; margin: 8px 0; }

    .action-buttons { display: flex; gap: 8px; margin-top: 12px; }
    .btn { padding: 6px 12px; border: none; border-radius: 3px; cursor: pointer; font-size: 12px; }
    .btn-primary { background: var(--vscode-button-background); color: var(--vscode-button-foreground); }
    .btn-primary:hover { background: var(--vscode-button-hoverBackground); }
    .btn-secondary { background: var(--vscode-button-secondaryBackground); color: var(--vscode-button-secondaryForeground); }
    .btn-secondary:hover { background: var(--vscode-button-secondaryHoverBackground); }

    .task-list { display: flex; flex-direction: column; gap: 4px; }
    .task { display: flex; align-items: center; gap: 8px; padding: 6px 8px; border-radius: 3px; font-size: 12px; }
    .task.pending { cursor: pointer; }
    .task.pending:hover { background: var(--vscode-list-hoverBackground); }
    .task.active { background: var(--vscode-editor-background); }
    .task.completed { opacity: 0.6; }
    .task.completed .task-title { text-decoration: line-through; }
    .status-icon { width: 16px; text-align: center; }
    .task-title { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .task-time { font-size: 11px; color: var(--vscode-descriptionForeground); }
  `;
}
```

**Step 2: Create provider.ts for WebviewViewProvider**

Create `src/sidebar/provider.ts`:
```typescript
import * as vscode from 'vscode';
import { StateManager, CurrentState } from '../state';
import { getSidebarHtml } from './getHtml';

export class SidebarProvider implements vscode.WebviewViewProvider {
  public static readonly viewType = 'morningRitual.sidebar';

  private view?: vscode.WebviewView;
  private currentState: CurrentState;

  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly stateManager: StateManager
  ) {
    this.currentState = stateManager.getCurrentState();

    // Listen for state changes
    stateManager.onStateChange(state => {
      this.currentState = state;
      this.updateWebview();
    });
  }

  public resolveWebviewView(
    webviewView: vscode.WebviewView,
    context: vscode.WebviewViewResolveContext,
    token: vscode.CancellationToken
  ): void {
    this.view = webviewView;

    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: [this.extensionUri],
    };

    // Handle messages from webview
    webviewView.webview.onDidReceiveMessage(async message => {
      switch (message.command) {
        case 'markDone':
          const state = this.stateManager.getCurrentState();
          if (state.currentTask) {
            await this.stateManager.markTaskDone(state.currentTask.id);
            await this.showTransitionNotification(state.currentTask.title);
          }
          break;
        case 'startTask':
          await this.stateManager.startTask(message.taskId);
          break;
        case 'switchTask':
          await this.showTaskPicker();
          break;
      }
    });

    this.updateWebview();
  }

  private updateWebview(): void {
    if (!this.view) return;

    const nonce = this.getNonce();
    this.view.webview.html = getSidebarHtml(this.view.webview, this.currentState, nonce);
  }

  private getNonce(): string {
    let text = '';
    const possible = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    for (let i = 0; i < 32; i++) {
      text += possible.charAt(Math.floor(Math.random() * possible.length));
    }
    return text;
  }

  private async showTransitionNotification(completedTaskTitle: string): Promise<void> {
    const state = this.stateManager.getCurrentState();
    const habits = state.dayPlan?.habits.find(h => !h.completed);
    const habitText = habits ? `→ ${habits.items.join(', ')}` : '';

    // Determine suggestion based on gap
    let suggestion = '';
    if (state.minutesUntilAnchor < 10) {
      suggestion = `Short gap. Take a break, next: ${state.nextAnchor?.title || 'EOD'}`;
    } else if (state.minutesUntilAnchor < 30) {
      const quickWins = state.dayPlan?.tasks.filter(t => !t.completed && t.estimateMinutes < state.minutesUntilAnchor);
      if (quickWins && quickWins.length > 0) {
        suggestion = `${state.minutesUntilAnchor}m free. Quick win: ${quickWins[0].title}?`;
      } else {
        suggestion = `${state.minutesUntilAnchor}m free. Take a break.`;
      }
    } else {
      const nextTask = state.dayPlan?.tasks.find(t => !t.completed);
      suggestion = nextTask
        ? `${state.minutesUntilAnchor}m free. Next: ${nextTask.title}?`
        : 'All tasks done!';
    }

    const selection = await vscode.window.showInformationMessage(
      `✓ ${completedTaskTitle}\n\n${habitText}\n\n${suggestion}`,
      'Start Next',
      'Snooze 5m',
      'Skip'
    );

    if (selection === 'Start Next') {
      const nextTask = state.dayPlan?.tasks.find(t => !t.completed);
      if (nextTask) {
        await this.stateManager.startTask(nextTask.id);
      }
    }
  }

  private async showTaskPicker(): Promise<void> {
    const state = this.stateManager.getCurrentState();
    if (!state.dayPlan) return;

    const tasks = state.dayPlan.tasks.filter(t => !t.completed);
    const items = tasks.map(t => ({
      label: t.title,
      description: `${t.estimateMinutes}m • ${t.priority} priority`,
      taskId: t.id,
    }));

    const selected = await vscode.window.showQuickPick(items, {
      placeHolder: 'Select task to work on',
    });

    if (selected) {
      await this.stateManager.startTask((selected as any).taskId);
    }
  }
}
```

**Step 3: Update extension.ts to register sidebar provider**

Update `src/extension.ts`:
```typescript
import * as vscode from 'vscode';
import * as os from 'os';
import * as path from 'path';
import { StateManager } from './state';
import { StatusBarManager } from './statusBar';
import { SidebarProvider } from './sidebar/provider';

let stateManager: StateManager | undefined;
let statusBarManager: StatusBarManager | undefined;

export async function activate(context: vscode.ExtensionContext) {
  console.log('Morning Ritual extension activating...');

  // Get data path from settings
  const config = vscode.workspace.getConfiguration('morningRitual');
  const dataPath = config.get<string>('dataPath') || '~/.morning-ritual';
  const expandedPath = dataPath.replace(/^~/, os.homedir());

  // Initialize managers
  stateManager = new StateManager(dataPath);
  statusBarManager = new StatusBarManager();

  // Connect state changes to status bar
  stateManager.onStateChange(state => {
    statusBarManager?.update(state);
  });

  // Initialize state manager (loads file, sets up watcher)
  await stateManager.initialize();

  // Register sidebar provider
  const sidebarProvider = new SidebarProvider(context.extensionUri, stateManager);
  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider(SidebarProvider.viewType, sidebarProvider)
  );

  // Register commands
  const openTodayCmd = vscode.commands.registerCommand('morningRitual.openToday', async () => {
    const filePath = path.join(expandedPath, 'today.md');
    try {
      const doc = await vscode.workspace.openTextDocument(filePath);
      await vscode.window.showTextDocument(doc);
    } catch {
      vscode.window.showWarningMessage('Morning Ritual: today.md not found. Run your morning ritual prompt first!');
    }
  });

  const markDoneCmd = vscode.commands.registerCommand('morningRitual.markDone', async () => {
    const state = stateManager?.getCurrentState();
    if (state?.currentTask) {
      await stateManager?.markTaskDone(state.currentTask.id);
      vscode.window.showInformationMessage(`✓ Completed: ${state.currentTask.title}`);
    } else {
      vscode.window.showWarningMessage('No active task to mark done');
    }
  });

  context.subscriptions.push(openTodayCmd, markDoneCmd);

  console.log('Morning Ritual extension activated');
}

export function deactivate() {
  stateManager?.dispose();
  statusBarManager?.dispose();
}
```

**Step 4: Build and verify**

Run:
```bash
npm run compile
```
Expected: Compiles without errors

**Step 5: Commit sidebar**

Run:
```bash
git add -A && git commit -m "feat: add sidebar webview with interactive task panel

- WebviewViewProvider for sidebar
- Task list with status icons and click-to-start
- Progress bars for current task and pace
- Done/Switch buttons with transition notifications
- Habit progress display
- CSP-compliant with nonce-based scripts"
```

---

## Task 6: Create Sample Data Files

**Files:**
- Create: `sample-data/today.md`
- Create: `sample-data/tasks.md`
- Create: `sample-data/habits.md`

**Step 1: Create sample today.md**

Create `sample-data/today.md`:
```markdown
# Today: 2026-01-02

## Anchors (immovable)
- 10:30-11:00 | Meeting | 1:1 with Sarah
- 12:00-12:30 | Anchor | Lunch
- 14:00-15:00 | Meeting | Team standup
- 17:30-18:00 | Anchor | Dog walk

## Tasks (flexible, priority order)
- [ ] Finish API refactor | @est(1h30m) @priority(high)
- [ ] Review PRs | @est(45m) @priority(medium)
- [ ] Prep Q1 roadmap | @est(2h) @priority(high)
- [ ] Reply to design feedback | @est(10m) @priority(low)
- [ ] Update ticket status | @est(5m) @priority(low)

## Habits Today
- [ ] 09:00 transition: stretch, water
- [ ] 10:30 transition: stretch, water
- [ ] 11:00 transition: stretch, water, mindfulness
- [ ] 12:30 transition: stretch, water
- [ ] 15:00 transition: stretch, water
- [ ] 17:00 transition: stretch, water
- [ ] 18:00 transition: stretch, water, mindfulness

## Metrics
- Completed: 0/5 tasks
- Focus time: 0h / 5h available
- Habits: 0/7
- Estimate accuracy: 0m
```

**Step 2: Create sample tasks.md**

Create `sample-data/tasks.md`:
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
- [ ] Clean up old branches @est(15m)

## Waiting
- [ ] Deploy after QA sign-off @blocked(qa)
```

**Step 3: Create sample habits.md**

Create `sample-data/habits.md`:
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

**Step 4: Commit sample data**

Run:
```bash
git add -A && git commit -m "feat: add sample data files for testing

- today.md with anchors, tasks, habits, metrics
- tasks.md with prioritized backlog
- habits.md with micro and anchor habits"
```

---

## Task 7: Add README and Final Polish

**Files:**
- Create: `README.md`
- Update: `package.json` with repository info

**Step 1: Create README.md**

Create `README.md`:
```markdown
# Morning Ritual

ADHD-friendly daily productivity system for VSCode/Cursor.

## Overview

Morning Ritual helps you structure your day with:
- **Task scheduling** that fits work into gaps between meetings
- **Pace tracking** so you know if you're on track
- **Transition prompts** for healthy micro-habits (stretch, water, mindfulness)
- **Simple markdown files** managed by AI prompts

## How It Works

1. **Morning:** Run your Cursor/AI prompt to generate `today.md` from your calendar and task backlog
2. **During day:** The extension shows your current task, time until next meeting, and pace
3. **At transitions:** Get prompted for micro-habits and suggestions for what to do next
4. **Evening:** Run your EOD prompt to review metrics and prioritize tomorrow

## Setup

1. Install the extension
2. Create `~/.morning-ritual/` directory
3. Copy sample files from `sample-data/` or run your morning ritual prompt
4. The extension activates automatically and watches for file changes

## File Structure

```
~/.morning-ritual/
├── today.md    # Today's schedule (generated by AI)
├── tasks.md    # Task backlog (updated by AI)
├── habits.md   # Habit definitions
└── journal/    # Archived days
```

## Commands

- `Morning Ritual: Open Today's Plan` - Open today.md
- `Morning Ritual: Mark Current Task Done` - Complete current task

## Configuration

- `morningRitual.dataPath` - Path to data directory (default: `~/.morning-ritual`)

## Development

```bash
npm install
npm run compile
# Press F5 to debug
```

## AI Prompts

See `docs/plans/2026-01-02-morning-ritual-design.md` for the morning and evening ritual prompts.
```

**Step 2: Commit README**

Run:
```bash
git add -A && git commit -m "docs: add README with setup and usage instructions"
```

---

## Summary

**Files created:**
- `package.json` - Extension manifest with commands, views, settings
- `tsconfig.json` - TypeScript configuration
- `esbuild.js` - Build script
- `.vscode/launch.json`, `.vscode/tasks.json` - Debug configuration
- `src/extension.ts` - Entry point, command registration
- `src/types.ts` - Data type definitions
- `src/parser.ts` - Markdown file parser
- `src/state.ts` - State manager with file watching
- `src/statusBar.ts` - Status bar display
- `src/sidebar/provider.ts` - Webview view provider
- `src/sidebar/getHtml.ts` - HTML generation
- `sample-data/*.md` - Sample data files
- `README.md` - Documentation

**To test:**
1. Copy `sample-data/` contents to `~/.morning-ritual/`
2. Press F5 to launch debug extension host
3. Look for status bar item and sidebar panel

**Next steps (Phase 2):**
- Add habit checkbox tracking in sidebar
- Improve transition suggestions with gap-aware task fitting
- Add settings UI for notification preferences
- Add keyboard shortcuts

