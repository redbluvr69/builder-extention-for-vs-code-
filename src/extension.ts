import * as vscode from 'vscode';

export function activate(context: vscode.ExtensionContext) {
	context.subscriptions.push(
		vscode.commands.registerCommand('architect-ai.start', () => {
			const panel = vscode.window.createWebviewPanel(
				'architectAI',
				'Architect AI',
				vscode.ViewColumn.One,
				{
					enableScripts: true,
					localResourceRoots: [vscode.Uri.joinPath(context.extensionUri, 'dist')]
				}
			);

			const scriptUri = panel.webview.asWebviewUri(
				vscode.Uri.joinPath(context.extensionUri, 'dist', 'webview.js')
			);

			panel.webview.html = `
				<!DOCTYPE html>
				<html lang="en">
				<head>
				<script src="https://cdn.tailwindcss.com"></script>
					<meta charset="UTF-8">
					<meta name="viewport" content="width=device-width, initial-scale=1.0">
					<title>Architect AI</title>
					<style>
						body { padding: 0; margin: 0; background-color: #020617; }
						#root { height: 100vh; }
					</style>
				</head>
				<body>
					<div id="root"></div>
					<script src="${scriptUri}"></script>
				</body>
				</html>
			`;
		})
	);
}