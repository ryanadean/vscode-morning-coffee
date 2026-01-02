import * as os from "node:os";
import * as path from "node:path";
import * as vscode from "vscode";
import { SidebarProvider } from "./sidebar/provider";
import { StateManager } from "./state";
import { StatusBarManager } from "./statusBar";

/**
 * Get the data path from config, expanding ~ to home directory
 */
function getDataPath(): string {
	const config = vscode.workspace.getConfiguration("morningRitual");
	const configPath = config.get<string>("dataPath", "~/.morning-ritual");
	if (configPath.startsWith("~")) {
		return path.join(os.homedir(), configPath.slice(1));
	}
	return configPath;
}

export function activate(context: vscode.ExtensionContext) {
	console.log("Morning Ritual extension activated");

	// Get data path from config
	const dataPath = getDataPath();

	// Initialize StateManager
	const stateManager = new StateManager();

	// Initialize StatusBarManager
	const statusBarManager = new StatusBarManager();

	// Connect state changes to status bar updates
	const stateChangeSubscription = stateManager.onStateChange((state) => {
		statusBarManager.update(state);
	});

	// Register SidebarProvider
	const sidebarProvider = new SidebarProvider(
		context.extensionUri,
		stateManager,
	);
	const sidebarRegistration = vscode.window.registerWebviewViewProvider(
		SidebarProvider.viewType,
		sidebarProvider,
	);

	// Register commands
	const openTodayCmd = vscode.commands.registerCommand(
		"morningRitual.openToday",
		async () => {
			const todayFilePath = stateManager.getTodayFilePath();
			try {
				const uri = vscode.Uri.file(todayFilePath);
				const doc = await vscode.workspace.openTextDocument(uri);
				await vscode.window.showTextDocument(doc);
			} catch (error) {
				vscode.window.showErrorMessage(
					`Could not open today's plan: ${error instanceof Error ? error.message : "File not found"}`,
				);
			}
		},
	);

	const markDoneCmd = vscode.commands.registerCommand(
		"morningRitual.markDone",
		async () => {
			const state = stateManager.getState();
			if (!state.currentTask) {
				vscode.window.showWarningMessage("No active task to mark as done.");
				return;
			}
			await stateManager.markTaskDone(state.currentTask.id);
		},
	);

	// Add all to context.subscriptions for disposal
	context.subscriptions.push(
		stateManager,
		statusBarManager,
		sidebarProvider,
		stateChangeSubscription,
		sidebarRegistration,
		openTodayCmd,
		markDoneCmd,
	);

	// Initialize the state manager (load state and start watching)
	stateManager.initialize().catch((error) => {
		console.error("Failed to initialize StateManager:", error);
	});
}

export function deactivate() {
	console.log("Morning Ritual extension deactivated");
}
