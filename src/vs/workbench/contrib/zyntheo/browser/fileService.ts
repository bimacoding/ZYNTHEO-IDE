import { localize2 } from '../../../../nls.js';
import { URI } from '../../../../base/common/uri.js';
import { Action2, registerAction2, MenuId } from '../../../../platform/actions/common/actions.js';
import { ServicesAccessor } from '../../../../editor/browser/editorExtensions.js';
import { ICodeEditorService } from '../../../../editor/browser/services/codeEditorService.js';
import { INotificationService } from '../../../../platform/notification/common/notification.js';
import { IFileService } from '../../../../platform/files/common/files.js';
import { IClipboardService } from '../../../../platform/clipboard/common/clipboardService.js';
import { IViewsService } from '../../../services/views/common/viewsService.js';
import { IDirectoryStrService } from '../common/directoryStrService.js';
import { messageOfSelection } from '../common/prompt/prompts.js';
import { IZyntheoModelService } from '../common/zyntheoModelService.js';
import { IChatThreadService } from './chatThreadService.js';
import { ZYNTHEO_VIEW_CONTAINER_ID } from './sidebarPane.js';



class FilePromptActionService extends Action2 {
	private static readonly ZYNTHEO_COPY_FILE_PROMPT_ID = 'zyntheo.copyfileprompt'

	constructor() {
		super({
			id: FilePromptActionService.ZYNTHEO_COPY_FILE_PROMPT_ID,
			title: localize2('voidCopyPrompt', 'Zyntheo: Copy Prompt'),
			menu: [{
				id: MenuId.ExplorerContext,
				group: '8_void',
				order: 1,
			}]
		});
	}

	async run(accessor: ServicesAccessor, uri: URI): Promise<void> {
		try {
			const fileService = accessor.get(IFileService);
			const clipboardService = accessor.get(IClipboardService)
			const directoryStrService = accessor.get(IDirectoryStrService)
			const zyntheoModelService = accessor.get(IZyntheoModelService)

			const stat = await fileService.stat(uri)

			const folderOpts = {
				maxChildren: 1000,
				maxCharsPerFile: 2_000_000,
			} as const

			let m: string = 'No contents detected'
			if (stat.isFile) {
				m = await messageOfSelection({
					type: 'File',
					uri,
					language: (await zyntheoModelService.getModelSafe(uri)).model?.getLanguageId() || '',
					state: { wasAddedAsCurrentFile: false, },
				}, {
					folderOpts,
					directoryStrService,
					fileService,
				})
			}

			if (stat.isDirectory) {
				m = await messageOfSelection({
					type: 'Folder',
					uri,
				}, {
					folderOpts,
					fileService,
					directoryStrService,
				})
			}

			await clipboardService.writeText(m)

		} catch (error) {
			const notificationService = accessor.get(INotificationService)
			notificationService.error(error + '')
		}
	}

}

registerAction2(FilePromptActionService)

async function addResourcesToZyntheoChat(
	accessor: ServicesAccessor,
	uri: URI | undefined,
	selectedUris: URI[] | undefined,
	startNewChat: boolean,
): Promise<void> {
	const fileService = accessor.get(IFileService);
	const zyntheoModelService = accessor.get(IZyntheoModelService);
	const chatThreadService = accessor.get(IChatThreadService);
	const viewsService = accessor.get(IViewsService);
	const editorService = accessor.get(ICodeEditorService);

	let targets: URI[] = [];
	if (Array.isArray(selectedUris) && selectedUris.length > 0) {
		targets = selectedUris.filter((u): u is URI => URI.isUri(u));
	} else if (URI.isUri(uri)) {
		targets = [uri];
	} else {
		const activeUri = editorService.getActiveCodeEditor()?.getModel()?.uri;
		if (activeUri) {
			targets = [activeUri];
		}
	}

	if (targets.length === 0) {
		return;
	}

	if (!viewsService.isViewContainerVisible(ZYNTHEO_VIEW_CONTAINER_ID)) {
		await viewsService.openViewContainer(ZYNTHEO_VIEW_CONTAINER_ID);
	}

	if (startNewChat) {
		chatThreadService.openNewThread({ forceNew: true, switchTo: true });
	}

	for (const targetUri of targets) {
		try {
			const stat = await fileService.stat(targetUri);
			if (stat.isDirectory) {
				chatThreadService.addNewStagingSelection({
					type: 'Folder',
					uri: targetUri,
				});
			} else {
				const language = (await zyntheoModelService.getModelSafe(targetUri)).model?.getLanguageId() || '';
				chatThreadService.addNewStagingSelection({
					type: 'File',
					uri: targetUri,
					language,
					state: { wasAddedAsCurrentFile: false },
				});
			}
		} catch (error) {
			const notificationService = accessor.get(INotificationService);
			notificationService.error(error + '');
		}
	}

	await chatThreadService.focusCurrentChat();
}

class AddFileToZyntheoChatAction extends Action2 {
	private static readonly ID = 'zyntheo.addFileToChat';

	constructor() {
		super({
			id: AddFileToZyntheoChatAction.ID,
			title: localize2('zyntheoAddFileToChat', 'Add File to Zyntheo Chat'),
			menu: [
				{ id: MenuId.ExplorerContext, group: '8_void', order: 2 },
				{ id: MenuId.EditorContext, group: '8_void', order: 2 },
				{ id: MenuId.EditorTitleContext, group: '8_void', order: 2 },
			],
		});
	}

	async run(accessor: ServicesAccessor, uri?: URI, selectedUris?: URI[]): Promise<void> {
		await addResourcesToZyntheoChat(accessor, uri, selectedUris, false);
	}
}

class AddFileToNewZyntheoChatAction extends Action2 {
	private static readonly ID = 'zyntheo.addFileToNewChat';

	constructor() {
		super({
			id: AddFileToNewZyntheoChatAction.ID,
			title: localize2('zyntheoAddFileToNewChat', 'Add File to New Zyntheo Chat'),
			menu: [
				{ id: MenuId.ExplorerContext, group: '8_void', order: 3 },
				{ id: MenuId.EditorContext, group: '8_void', order: 3 },
				{ id: MenuId.EditorTitleContext, group: '8_void', order: 3 },
			],
		});
	}

	async run(accessor: ServicesAccessor, uri?: URI, selectedUris?: URI[]): Promise<void> {
		await addResourcesToZyntheoChat(accessor, uri, selectedUris, true);
	}
}

registerAction2(AddFileToZyntheoChatAction);
registerAction2(AddFileToNewZyntheoChatAction);
