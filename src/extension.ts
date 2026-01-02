import * as vscode from "vscode";

export function activate(context: vscode.ExtensionContext) {
	console.log("Morning Ritual extension activated");

	// Register commands
	const openTodayCmd = vscode.commands.registerCommand(
		"morningRitual.openToday",
		() => {
			vscode.window.showInformationMessage(
				"Morning Ritual: Extension is working!",
			);
		},
	);

	const markDoneCmd = vscode.commands.registerCommand(
		"morningRitual.markDone",
		() => {
			vscode.window.showInformationMessage(
				"Morning Ritual: Mark done command triggered",
			);
		},
	);

	context.subscriptions.push(openTodayCmd, markDoneCmd);
}

export function deactivate() {
	console.log("Morning Ritual extension deactivated");
}
