/*--------------------------------------------------------------------------------------
 *  Copyright 2025 Glass Devtools, Inc. All rights reserved.
 *  Licensed under the Apache License, Version 2.0. See LICENSE.txt for more information.
 *--------------------------------------------------------------------------------------*/

import React, { useCallback, useEffect, useMemo, useState, useRef } from 'react'; // Added useRef import just in case it was missed, though likely already present
import { ProviderName, SettingName, displayInfoOfSettingName, providerNames, VoidStatefulModelInfo, customSettingNamesOfProvider, RefreshableProviderName, refreshableProviderNames, displayInfoOfProviderName, nonlocalProviderNames, localProviderNames, GlobalSettingName, displayInfoOfFeatureName, isProviderNameDisabled, subTextMdOfProviderName, BrowserAutomationMode, HttpCompatibilityMode } from '../../../../common/zyntheoSettingsTypes.js'
import ErrorBoundary from '../sidebar-tsx/ErrorBoundary.js'
import { VoidButtonBgDarken, VoidCustomDropdownBox, VoidInputBox2, VoidSimpleInputBox, VoidSwitch } from '../util/inputs.js'
import { useAccessor, useIsDark, useIsOptedOut, useRefreshModelListener, useRefreshModelState, useSettingsState } from '../util/services.js'
import { X, RefreshCw, Loader2, Check, Asterisk, Plus, Boxes, Cpu, Cloud, SlidersHorizontal, Settings2, Plug, LayoutGrid, Sparkles, Globe, Brain, LucideIcon } from 'lucide-react'
import { ModelDropdown } from './ModelDropdown.js'
import { ChatMarkdownRender } from '../markdown/ChatMarkdownRender.js'
import { WarningBox } from './WarningBox.js'
import { os } from '../../../../common/helpers/systemInfo.js'
import { IconLoading } from '../sidebar-tsx/SidebarChat.js'
import { ToolApprovalType, toolApprovalTypes } from '../../../../common/toolsServiceTypes.js'
import Severity from '../../../../../../../base/common/severity.js'
import { getModelCapabilities, modelOverrideKeys, ModelOverrides } from '../../../../common/modelCapabilities.js';
import { TransferEditorType } from '../../../extensionTransferTypes.js';
import { MCPServer } from '../../../../common/mcpServiceTypes.js';
import { useMCPServiceState } from '../util/services.js';
import { OPT_OUT_KEY } from '../../../../common/storageKeys.js';
import { StorageScope, StorageTarget } from '../../../../../../../platform/storage/common/storage.js';

type Tab =
	| 'models'
	| 'localProviders'
	| 'providers'
	| 'featureOptions'
	| 'browserNetwork'
	| 'codeIntelligence'
	| 'mcp'
	| 'general'
	| 'all';

const SettingsPageHeader = ({ title, description, action }: { title: string, description?: React.ReactNode, action?: React.ReactNode }) => {
	return <div className='flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 mb-5'>
		<div className='min-w-0'>
			<h2 className='text-2xl font-semibold tracking-tight text-zyntheo-fg-1'>{title}</h2>
			{description ? <div className='text-sm text-zyntheo-fg-3 mt-1 leading-relaxed'>{description}</div> : null}
		</div>
		{action ? <div className='shrink-0'>{action}</div> : null}
	</div>
}

const SettingsCard = ({ children, className }: { children: React.ReactNode, className?: string }) => {
	return <div className={`rounded-xl border border-zyntheo-border-2 bg-zyntheo-bg-1/70 overflow-hidden ${className ?? ''}`}>
		{children}
	</div>
}

const SettingsRow = ({ title, description, control }: { title: string, description?: React.ReactNode, control: React.ReactNode }) => {
	return <div className='flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 py-3.5 px-4 border-b border-zyntheo-border-2 last:border-b-0'>
		<div className='min-w-0'>
			<div className='text-sm font-medium text-zyntheo-fg-1'>{title}</div>
			{description ? <div className='text-xs text-zyntheo-fg-3 mt-0.5 leading-relaxed'>{description}</div> : null}
		</div>
		<div className='shrink-0 flex items-center gap-2'>{control}</div>
	</div>
}

const SettingsActionGrid = ({ children }: { children: React.ReactNode }) => {
	return <div className='grid grid-cols-1 sm:grid-cols-2 gap-2 p-4'>{children}</div>
}


const ButtonLeftTextRightOption = ({ text, leftButton }: { text: string, leftButton?: React.ReactNode }) => {

	return <div className='flex items-center text-zyntheo-fg-3 px-3 py-0.5 rounded-sm overflow-hidden gap-2'>
		{leftButton ? leftButton : null}
		<span>
			{text}
		</span>
	</div>
}

// models
const RefreshModelButton = ({ providerName }: { providerName: RefreshableProviderName }) => {

	const refreshModelState = useRefreshModelState()

	const accessor = useAccessor()
	const refreshModelService = accessor.get('IRefreshModelService')
	const metricsService = accessor.get('IMetricsService')

	const [justFinished, setJustFinished] = useState<null | 'finished' | 'error'>(null)

	useRefreshModelListener(
		useCallback((providerName2, refreshModelState) => {
			if (providerName2 !== providerName) return
			const { state } = refreshModelState[providerName]
			if (!(state === 'finished' || state === 'error')) return
			// now we know we just entered 'finished' state for this providerName
			setJustFinished(state)
			const tid = setTimeout(() => { setJustFinished(null) }, 2000)
			return () => clearTimeout(tid)
		}, [providerName])
	)

	const { state } = refreshModelState[providerName]

	const { title: providerTitle } = displayInfoOfProviderName(providerName)

	return <ButtonLeftTextRightOption

		leftButton={
			<button
				className='flex items-center'
				disabled={state === 'refreshing' || justFinished !== null}
				onClick={() => {
					refreshModelService.startRefreshingModels(providerName, { enableProviderOnSuccess: false, doNotFire: false })
					metricsService.capture('Click', { providerName, action: 'Refresh Models' })
				}}
			>
				{justFinished === 'finished' ? <Check className='stroke-green-500 size-3' />
					: justFinished === 'error' ? <X className='stroke-red-500 size-3' />
						: state === 'refreshing' ? <Loader2 className='size-3 animate-spin' />
							: <RefreshCw className='size-3' />}
			</button>
		}

		text={justFinished === 'finished' ? `${providerTitle} Models are up-to-date!`
			: justFinished === 'error' ? `${providerTitle} not found!`
				: `Manually refresh ${providerTitle} models.`}
	/>
}

const RefreshableModels = () => {
	const settingsState = useSettingsState()


	const buttons = refreshableProviderNames.map(providerName => {
		if (!settingsState.settingsOfProvider[providerName]._didFillInProviderSettings) return null
		return <RefreshModelButton key={providerName} providerName={providerName} />
	})

	return <>
		{buttons}
	</>

}



export const AnimatedCheckmarkButton = ({ text, className }: { text?: string, className?: string }) => {
	const [dashOffset, setDashOffset] = useState(40);

	useEffect(() => {
		const startTime = performance.now();
		const duration = 500; // 500ms animation

		const animate = (currentTime: number) => {
			const elapsed = currentTime - startTime;
			const progress = Math.min(elapsed / duration, 1);
			const newOffset = 40 - (progress * 40);

			setDashOffset(newOffset);

			if (progress < 1) {
				requestAnimationFrame(animate);
			}
		};

		const animationId = requestAnimationFrame(animate);
		return () => cancelAnimationFrame(animationId);
	}, []);

	return <div
		className={`flex items-center gap-1.5 w-fit
			${className ? className : `px-2 py-0.5 text-xs text-zinc-900 bg-zinc-100 rounded-sm`}
		`}
	>
		<svg className="size-4" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
			<path
				d="M5 13l4 4L19 7"
				stroke="currentColor"
				strokeWidth="2"
				strokeLinecap="round"
				strokeLinejoin="round"
				style={{
					strokeDasharray: 40,
					strokeDashoffset: dashOffset
				}}
			/>
		</svg>
		{text}
	</div>
}


const AddButton = ({ disabled, text = 'Add', ...props }: { disabled?: boolean, text?: React.ReactNode } & React.ButtonHTMLAttributes<HTMLButtonElement>) => {

	return <button
		disabled={disabled}
		className={`bg-[#0e70c0] px-3 py-1.5 text-white rounded-lg text-sm font-medium ${!disabled ? 'hover:bg-[#1177cb] cursor-pointer' : 'opacity-50 cursor-not-allowed bg-opacity-70'}`}
		{...props}
	>{text}</button>

}

// ConfirmButton prompts for a second click to confirm an action, cancels if clicking outside
const ConfirmButton = ({ children, onConfirm, className }: { children: React.ReactNode, onConfirm: () => void, className?: string }) => {
	const [confirm, setConfirm] = useState(false);
	const ref = useRef<HTMLDivElement>(null);
	useEffect(() => {
		if (!confirm) return;
		const handleClickOutside = (e: MouseEvent) => {
			if (ref.current && !ref.current.contains(e.target as Node)) {
				setConfirm(false);
			}
		};
		document.addEventListener('click', handleClickOutside);
		return () => document.removeEventListener('click', handleClickOutside);
	}, [confirm]);
	return (
		<div ref={ref} className={`inline-block`}>
			<VoidButtonBgDarken className={className} onClick={() => {
				if (!confirm) {
					setConfirm(true);
				} else {
					onConfirm();
					setConfirm(false);
				}
			}}>
				{confirm ? `Confirm Reset` : children}
			</VoidButtonBgDarken>
		</div>
	);
};

// ---------------- Simplified Model Settings Dialog ------------------

// keys of ModelOverrides we allow the user to override



// This new dialog replaces the verbose UI with a single JSON override box.
const SimpleModelSettingsDialog = ({
	isOpen,
	onClose,
	modelInfo,
}: {
	isOpen: boolean;
	onClose: () => void;
	modelInfo: { modelName: string; providerName: ProviderName; type: 'autodetected' | 'custom' | 'default' } | null;
}) => {
	if (!isOpen || !modelInfo) return null;

	const { modelName, providerName, type } = modelInfo;
	const accessor = useAccessor()
	const settingsState = useSettingsState()
	const mouseDownInsideModal = useRef(false); // Ref to track mousedown origin
	const settingsStateService = accessor.get('IZyntheoSettingsService')

	// current overrides and defaults
	const defaultModelCapabilities = getModelCapabilities(providerName, modelName, undefined);
	const currentOverrides = settingsState.overridesOfModel?.[providerName]?.[modelName] ?? undefined;
	const { recognizedModelName, isUnrecognizedModel } = defaultModelCapabilities

	// Create the placeholder with the default values for allowed keys
	const partialDefaults: Partial<ModelOverrides> = {};
	for (const k of modelOverrideKeys) { if (defaultModelCapabilities[k]) partialDefaults[k] = defaultModelCapabilities[k] as any; }
	const placeholder = JSON.stringify(partialDefaults, null, 2);

	const [overrideEnabled, setOverrideEnabled] = useState<boolean>(() => !!currentOverrides);

	const [errorMsg, setErrorMsg] = useState<string | null>(null);

	const textAreaRef = useRef<HTMLTextAreaElement | null>(null)

	// reset when dialog toggles
	useEffect(() => {
		if (!isOpen) return;
		const cur = settingsState.overridesOfModel?.[providerName]?.[modelName];
		setOverrideEnabled(!!cur);
		setErrorMsg(null);
	}, [isOpen, providerName, modelName, settingsState.overridesOfModel, placeholder]);

	const onSave = async () => {
		// if disabled override, reset overrides
		if (!overrideEnabled) {
			await settingsStateService.setOverridesOfModel(providerName, modelName, undefined);
			onClose();
			return;
		}

		// enabled overrides
		// parse json
		let parsedInput: Record<string, unknown>

		if (textAreaRef.current?.value) {
			try {
				parsedInput = JSON.parse(textAreaRef.current.value);
			} catch (e) {
				setErrorMsg('Invalid JSON');
				return;
			}
		} else {
			setErrorMsg('Invalid JSON');
			return;
		}

		// only keep allowed keys
		const cleaned: Partial<ModelOverrides> = {};
		for (const k of modelOverrideKeys) {
			if (!(k in parsedInput)) continue
			const isEmpty = parsedInput[k] === '' || parsedInput[k] === null || parsedInput[k] === undefined;
			if (!isEmpty) {
				cleaned[k] = parsedInput[k] as any;
			}
		}
		await settingsStateService.setOverridesOfModel(providerName, modelName, cleaned);
		onClose();
	};

	const sourcecodeOverridesLink = `https://github.com/bimacoding/ZYNTHEO-IDE/blob/2e5ecb291d33afbe4565921664fb7e183189c1c5/src/vs/workbench/contrib/zyntheo/common/modelCapabilities.ts#L146-L172`

	return (
		<div // Backdrop
			className="fixed inset-0 bg-black/50 flex items-center justify-center z-[9999999]"
			onMouseDown={() => {
				mouseDownInsideModal.current = false;
			}}
			onMouseUp={() => {
				if (!mouseDownInsideModal.current) {
					onClose();
				}
				mouseDownInsideModal.current = false;
			}}
		>
			{/* MODAL */}
			<div
				className="bg-zyntheo-bg-1 rounded-md p-4 max-w-xl w-full shadow-xl overflow-y-auto max-h-[90vh]"
				onClick={(e) => e.stopPropagation()} // Keep stopping propagation for normal clicks inside
				onMouseDown={(e) => {
					mouseDownInsideModal.current = true;
					e.stopPropagation();
				}}
			>
				<div className="flex justify-between items-center mb-4">
					<h3 className="text-lg font-medium">
						Change Defaults for {modelName} ({displayInfoOfProviderName(providerName).title})
					</h3>
					<button
						onClick={onClose}
						className="text-zyntheo-fg-3 hover:text-zyntheo-fg-1"
					>
						<X className="size-5" />
					</button>
				</div>

				{/* Display model recognition status */}
				<div className="text-sm text-zyntheo-fg-3 mb-4">
					{type === 'default' ? `${modelName} comes packaged with Zyntheo, so you shouldn't need to change these settings.`
						: isUnrecognizedModel
							? `Model not recognized by Zyntheo.`
							: `Zyntheo recognizes ${modelName} ("${recognizedModelName}").`}
				</div>


				{/* override toggle */}
				<div className="flex items-center gap-2 mb-4">
					<VoidSwitch size='xs' value={overrideEnabled} onChange={setOverrideEnabled} />
					<span className="text-zyntheo-fg-3 text-sm">Override model defaults</span>
				</div>

				{/* Informational link */}
				{overrideEnabled && <div className="text-sm text-zyntheo-fg-3 mb-4">
					<ChatMarkdownRender string={`See the [sourcecode](${sourcecodeOverridesLink}) for a reference on how to set this JSON (advanced).`} chatMessageLocation={undefined} />
				</div>}

				<textarea
					key={overrideEnabled + ''}
					ref={textAreaRef}
					className={`w-full min-h-[200px] p-2 rounded-sm border border-zyntheo-border-2 bg-zyntheo-bg-2 resize-none font-mono text-sm ${!overrideEnabled ? 'text-zyntheo-fg-3' : ''}`}
					defaultValue={overrideEnabled && currentOverrides ? JSON.stringify(currentOverrides, null, 2) : placeholder}
					placeholder={placeholder}
					readOnly={!overrideEnabled}
				/>
				{errorMsg && (
					<div className="text-red-500 mt-2 text-sm">{errorMsg}</div>
				)}


				<div className="flex justify-end gap-2 mt-4">
					<VoidButtonBgDarken onClick={onClose} className="px-3 py-1">
						Cancel
					</VoidButtonBgDarken>
					<VoidButtonBgDarken
						onClick={onSave}
						className="px-3 py-1 bg-[#0e70c0] text-white"
					>
						Save
					</VoidButtonBgDarken>
				</div>
			</div>
		</div>
	);
};




export const ModelDump = ({ filteredProviders }: { filteredProviders?: ProviderName[] }) => {
	const accessor = useAccessor()
	const settingsStateService = accessor.get('IZyntheoSettingsService')
	const settingsState = useSettingsState()

	// State to track which model's settings dialog is open
	const [openSettingsModel, setOpenSettingsModel] = useState<{
		modelName: string,
		providerName: ProviderName,
		type: 'autodetected' | 'custom' | 'default'
	} | null>(null);

	// States for add model functionality
	const [isAddModelOpen, setIsAddModelOpen] = useState(false);
	const [showCheckmark, setShowCheckmark] = useState(false);
	const [userChosenProviderName, setUserChosenProviderName] = useState<ProviderName | null>(null);
	const [modelName, setModelName] = useState<string>('');
	const [errorString, setErrorString] = useState('');

	// a dump of all the enabled providers' models
	const modelDump: (VoidStatefulModelInfo & { providerName: ProviderName, providerEnabled: boolean })[] = []

	// Use either filtered providers or all providers
	const providersToShow = filteredProviders || providerNames;

	for (let providerName of providersToShow) {
		const providerSettings = settingsState.settingsOfProvider[providerName]
		// if (!providerSettings.enabled) continue
		modelDump.push(...providerSettings.models.map(model => ({ ...model, providerName, providerEnabled: !!providerSettings._didFillInProviderSettings })))
	}

	// sort by hidden
	modelDump.sort((a, b) => {
		return Number(b.providerEnabled) - Number(a.providerEnabled)
	})

	// Add model handler
	const handleAddModel = () => {
		if (!userChosenProviderName) {
			setErrorString('Please select a provider.');
			return;
		}
		if (!modelName) {
			setErrorString('Please enter a model name.');
			return;
		}

		// Check if model already exists
		if (settingsState.settingsOfProvider[userChosenProviderName].models.find(m => m.modelName === modelName)) {
			setErrorString(`This model already exists.`);
			return;
		}

		settingsStateService.addModel(userChosenProviderName, modelName);
		setShowCheckmark(true);
		setTimeout(() => {
			setShowCheckmark(false);
			setIsAddModelOpen(false);
			setUserChosenProviderName(null);
			setModelName('');
		}, 1500);
		setErrorString('');
	};

	return <div className='rounded-xl border border-zyntheo-border-2 bg-zyntheo-bg-1/70 overflow-hidden'>
		{modelDump.map((m, i) => {
			const { isHidden, type, modelName, providerName, providerEnabled } = m

			const isNewProviderName = (i > 0 ? modelDump[i - 1] : undefined)?.providerName !== providerName

			const providerTitle = displayInfoOfProviderName(providerName).title

			const disabled = !providerEnabled
			const value = disabled ? false : !isHidden

			const tooltipName = (
				disabled ? `Add ${providerTitle} to enable`
					: value === true ? 'Show in Dropdown'
						: 'Hide from Dropdown'
			)


			const detailAboutModel = type === 'autodetected' ?
				<Asterisk size={14} className="inline-block align-text-top brightness-115 stroke-[2] text-[#0e70c0]" data-tooltip-id='zyntheo-tooltip' data-tooltip-place='right' data-tooltip-content='Detected locally' />
				: type === 'custom' ?
					<Asterisk size={14} className="inline-block align-text-top brightness-115 stroke-[2] text-[#0e70c0]" data-tooltip-id='zyntheo-tooltip' data-tooltip-place='right' data-tooltip-content='Custom model' />
					: undefined

			const hasOverrides = !!settingsState.overridesOfModel?.[providerName]?.[modelName]

			return <div key={`${modelName}${providerName}`}
				className={`flex items-center justify-between gap-3 hover:bg-black/5 dark:hover:bg-white/5 py-2.5 px-4 overflow-hidden cursor-default group border-b border-zyntheo-border-2 last:border-b-0
				`}
			>
				{/* left part is width:full */}
				<div className={`flex flex-grow items-center gap-3 min-w-0`}>
					<span className='w-28 shrink-0 text-xs font-medium text-zyntheo-fg-3 truncate'>{isNewProviderName ? providerTitle : ''}</span>
					<span className='min-w-0 truncate text-sm text-zyntheo-fg-1'>{modelName}</span>
				</div>

				{/* right part is anything that fits */}
				<div className="flex items-center gap-2 w-fit">

					{/* Advanced Settings button (gear). Hide entirely when provider/model disabled. */}
					{disabled ? null : (
						<div className="w-5 flex items-center justify-center">
							<button
								onClick={() => { setOpenSettingsModel({ modelName, providerName, type }) }}
								data-tooltip-id='zyntheo-tooltip'
								data-tooltip-place='right'
								data-tooltip-content='Advanced Settings'
								className={`${hasOverrides ? '' : 'opacity-0 group-hover:opacity-100'} transition-opacity`}
							>
								<Plus size={12} className="text-zyntheo-fg-3 opacity-50" />
							</button>
						</div>
					)}

					{/* Blue star */}
					{detailAboutModel}


					{/* Switch */}
					<VoidSwitch
						value={value}
						onChange={() => { settingsStateService.toggleModelHidden(providerName, modelName); }}
						disabled={disabled}
						size='sm'

						data-tooltip-id='zyntheo-tooltip'
						data-tooltip-place='right'
						data-tooltip-content={tooltipName}
					/>

					{/* X button */}
					<div className={`w-5 flex items-center justify-center`}>
						{type === 'default' || type === 'autodetected' ? null : <button
							onClick={() => { settingsStateService.deleteModel(providerName, modelName); }}
							data-tooltip-id='zyntheo-tooltip'
							data-tooltip-place='right'
							data-tooltip-content='Delete'
							className={`${hasOverrides ? '' : 'opacity-0 group-hover:opacity-100'} transition-opacity`}
						>
							<X size={12} className="text-zyntheo-fg-3 opacity-50" />
						</button>}
					</div>
				</div>
			</div>
		})}

		{/* Add Model Section */}
		{showCheckmark ? (
			<div className="p-4 border-t border-zyntheo-border-2">
				<AnimatedCheckmarkButton text='Added' className="bg-[#0e70c0] text-white px-3 py-1 rounded-lg" />
			</div>
		) : isAddModelOpen ? (
			<div className="p-4 border-t border-zyntheo-border-2">
				<form className="flex flex-wrap items-center gap-2">

					{/* Provider dropdown */}
					<ErrorBoundary>
						<VoidCustomDropdownBox
							options={providersToShow}
							selectedOption={userChosenProviderName}
							onChangeOption={(pn) => setUserChosenProviderName(pn)}
							getOptionDisplayName={(pn) => pn ? displayInfoOfProviderName(pn).title : 'Provider Name'}
							getOptionDropdownName={(pn) => pn ? displayInfoOfProviderName(pn).title : 'Provider Name'}
							getOptionsEqual={(a, b) => a === b}
							className="max-w-32 mx-2 w-full resize-none bg-zyntheo-bg-1 text-zyntheo-fg-1 placeholder:text-zyntheo-fg-3 border border-zyntheo-border-2 focus:border-zyntheo-border-1 py-1 px-2 rounded"
							arrowTouchesText={false}
						/>
					</ErrorBoundary>

					{/* Model name input */}
					<ErrorBoundary>
						<VoidSimpleInputBox
							value={modelName}
							compact={true}
							onChangeValue={setModelName}
							placeholder='Model Name'
							className='max-w-32'
						/>
					</ErrorBoundary>

					{/* Add button */}
					<ErrorBoundary>
						<AddButton
							type='button'
							disabled={!modelName || !userChosenProviderName}
							onClick={handleAddModel}
						/>
					</ErrorBoundary>

					{/* X button to cancel */}
					<button
						type="button"
						onClick={() => {
							setIsAddModelOpen(false);
							setErrorString('');
							setModelName('');
							setUserChosenProviderName(null);
						}}
						className='text-zyntheo-fg-4'
					>
						<X className='size-4' />
					</button>
				</form>

				{errorString && (
					<div className='text-red-500 truncate whitespace-nowrap mt-1'>
						{errorString}
					</div>
				)}
			</div>
		) : (
			<button
				type="button"
				className="w-full text-zyntheo-fg-3 flex items-center gap-2 hover:text-zyntheo-fg-1 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer px-4 py-3 text-sm border-t border-zyntheo-border-2"
				onClick={() => setIsAddModelOpen(true)}
			>
				<Plus size={16} />
				<span>Add a model</span>
			</button>
		)}

		{/* Model Settings Dialog */}
		<SimpleModelSettingsDialog
			isOpen={openSettingsModel !== null}
			onClose={() => setOpenSettingsModel(null)}
			modelInfo={openSettingsModel}
		/>
	</div>
}



// providers

const ProviderSetting = ({ providerName, settingName, subTextMd }: { providerName: ProviderName, settingName: SettingName, subTextMd: React.ReactNode }) => {

	const { title: settingTitle, placeholder, isPasswordField } = displayInfoOfSettingName(providerName, settingName)

	const accessor = useAccessor()
	const zyntheoSettingsService = accessor.get('IZyntheoSettingsService')
	const settingsState = useSettingsState()

	const settingValue = settingsState.settingsOfProvider[providerName][settingName] as string // this should always be a string in this component
	if (typeof settingValue !== 'string') {
		console.log('Error: Provider setting had a non-string value.')
		return
	}

	// Create a stable callback reference using useCallback with proper dependencies
	const handleChangeValue = useCallback((newVal: string) => {
		zyntheoSettingsService.setSettingOfProvider(providerName, settingName, newVal)
	}, [zyntheoSettingsService, providerName, settingName]);

	return <ErrorBoundary>
		<div className='my-1'>
			<VoidSimpleInputBox
				value={settingValue}
				onChangeValue={handleChangeValue}
				placeholder={`${settingTitle} (${placeholder})`}
				passwordBlur={isPasswordField}
				compact={true}
			/>
			{!subTextMd ? null : <div className='py-1 px-3 opacity-50 text-sm'>
				{subTextMd}
			</div>}
		</div>
	</ErrorBoundary>
}

// const OldSettingsForProvider = ({ providerName, showProviderTitle }: { providerName: ProviderName, showProviderTitle: boolean }) => {
// 	const voidSettingsState = useSettingsState()

// 	const needsModel = isProviderNameDisabled(providerName, voidSettingsState) === 'addModel'

// 	// const accessor = useAccessor()
// 	// const zyntheoSettingsService = accessor.get('IZyntheoSettingsService')

// 	// const { enabled } = voidSettingsState.settingsOfProvider[providerName]
// 	const settingNames = customSettingNamesOfProvider(providerName)

// 	const { title: providerTitle } = displayInfoOfProviderName(providerName)

// 	return <div className='my-4'>

// 		<div className='flex items-center w-full gap-4'>
// 			{showProviderTitle && <h3 className='text-xl truncate'>{providerTitle}</h3>}

// 			{/* enable provider switch */}
// 			{/* <VoidSwitch
// 				value={!!enabled}
// 				onChange={
// 					useCallback(() => {
// 						const enabledRef = zyntheoSettingsService.state.settingsOfProvider[providerName].enabled
// 						zyntheoSettingsService.setSettingOfProvider(providerName, 'enabled', !enabledRef)
// 					}, [zyntheoSettingsService, providerName])}
// 				size='sm+'
// 			/> */}
// 		</div>

// 		<div className='px-0'>
// 			{/* settings besides models (e.g. api key) */}
// 			{settingNames.map((settingName, i) => {
// 				return <ProviderSetting key={settingName} providerName={providerName} settingName={settingName} />
// 			})}

// 			{needsModel ?
// 				providerName === 'ollama' ?
// 					<WarningBox text={`Please install an Ollama model. We'll auto-detect it.`} />
// 					: <WarningBox text={`Please add a model for ${providerTitle} (Models section).`} />
// 				: null}
// 		</div>
// 	</div >
// }


export const SettingsForProvider = ({ providerName, showProviderTitle, showProviderSuggestions }: { providerName: ProviderName, showProviderTitle: boolean, showProviderSuggestions: boolean }) => {
	const voidSettingsState = useSettingsState()

	const needsModel = isProviderNameDisabled(providerName, voidSettingsState) === 'addModel'

	// const accessor = useAccessor()
	// const zyntheoSettingsService = accessor.get('IZyntheoSettingsService')

	// const { enabled } = voidSettingsState.settingsOfProvider[providerName]
	const settingNames = customSettingNamesOfProvider(providerName)

	const { title: providerTitle } = displayInfoOfProviderName(providerName)

	return <SettingsCard className='mb-3'>

		<div className='flex items-center w-full gap-4 px-4 pt-4 pb-2'>
			{showProviderTitle && <h3 className='text-base font-semibold truncate'>{providerTitle}</h3>}

			{/* enable provider switch */}
			{/* <VoidSwitch
				value={!!enabled}
				onChange={
					useCallback(() => {
						const enabledRef = zyntheoSettingsService.state.settingsOfProvider[providerName].enabled
						zyntheoSettingsService.setSettingOfProvider(providerName, 'enabled', !enabledRef)
					}, [zyntheoSettingsService, providerName])}
				size='sm+'
			/> */}
		</div>

		<div className='px-4 pb-4'>
			{/* settings besides models (e.g. api key) */}
			{settingNames.map((settingName, i) => {

				return <ProviderSetting
					key={settingName}
					providerName={providerName}
					settingName={settingName}
					subTextMd={i !== settingNames.length - 1 ? null
						: <ChatMarkdownRender string={subTextMdOfProviderName(providerName)} chatMessageLocation={undefined} />}
				/>
			})}

			{showProviderSuggestions && needsModel ?
				providerName === 'ollama' ?
					<WarningBox className="pl-2 mb-4" text={`Please install an Ollama model. We'll auto-detect it.`} />
					: <WarningBox className="pl-2 mb-4" text={`Please add a model for ${providerTitle} (Models section).`} />
				: null}
		</div>
	</SettingsCard>
}


export const ZyntheoProviderSettings = ({ providerNames }: { providerNames: ProviderName[] }) => {
	return <>
		{providerNames.map(providerName =>
			<SettingsForProvider key={providerName} providerName={providerName} showProviderTitle={true} showProviderSuggestions={true} />
		)}
	</>
}


type TabName = 'models' | 'general'
export const AutoDetectLocalModelsToggle = () => {
	const settingName: GlobalSettingName = 'autoRefreshModels'

	const accessor = useAccessor()
	const zyntheoSettingsService = accessor.get('IZyntheoSettingsService')
	const metricsService = accessor.get('IMetricsService')

	const voidSettingsState = useSettingsState()

	// right now this is just `enabled_autoRefreshModels`
	const enabled = voidSettingsState.globalSettings[settingName]

	return <ButtonLeftTextRightOption
		leftButton={<VoidSwitch
			size='xxs'
			value={enabled}
			onChange={(newVal) => {
				zyntheoSettingsService.setGlobalSetting(settingName, newVal)
				metricsService.capture('Click', { action: 'Autorefresh Toggle', settingName, enabled: newVal })
			}}
		/>}
		text={`Automatically detect local providers and models (${refreshableProviderNames.map(providerName => displayInfoOfProviderName(providerName).title).join(', ')}).`}
	/>


}

export const AIInstructionsBox = () => {
	const accessor = useAccessor()
	const zyntheoSettingsService = accessor.get('IZyntheoSettingsService')
	const voidSettingsState = useSettingsState()
	return <VoidInputBox2
		className='min-h-[120px] p-3 rounded-xl border border-zyntheo-border-2 bg-zyntheo-bg-1'
		initValue={voidSettingsState.globalSettings.aiInstructions}
		placeholder={`Do not change my indentation or delete my comments. When writing TS or JS, do not add ;'s. Write new code using Rust if possible. `}
		multiline
		onChangeText={(newText) => {
			zyntheoSettingsService.setGlobalSetting('aiInstructions', newText)
		}}
	/>
}

const FastApplyMethodDropdown = () => {
	const accessor = useAccessor()
	const zyntheoSettingsService = accessor.get('IZyntheoSettingsService')

	const options = useMemo(() => [true, false], [])

	const onChangeOption = useCallback((newVal: boolean) => {
		zyntheoSettingsService.setGlobalSetting('enableFastApply', newVal)
	}, [zyntheoSettingsService])

	return <VoidCustomDropdownBox
		className='text-xs text-zyntheo-fg-3 bg-zyntheo-bg-1 border border-zyntheo-border-1 rounded p-0.5 px-1'
		options={options}
		selectedOption={zyntheoSettingsService.state.globalSettings.enableFastApply}
		onChangeOption={onChangeOption}
		getOptionDisplayName={(val) => val ? 'Fast Apply' : 'Slow Apply'}
		getOptionDropdownName={(val) => val ? 'Fast Apply' : 'Slow Apply'}
		getOptionDropdownDetail={(val) => val ? 'Output Search/Replace blocks' : 'Rewrite whole files'}
		getOptionsEqual={(a, b) => a === b}
	/>

}


export const OllamaSetupInstructions = ({ sayWeAutoDetect }: { sayWeAutoDetect?: boolean }) => {
	return <div className='prose-p:my-0 prose-ol:list-decimal prose-p:py-0 prose-ol:my-0 prose-ol:py-0 prose-span:my-0 prose-span:py-0 text-zyntheo-fg-3 text-sm list-decimal select-text'>
		<div className=''><ChatMarkdownRender string={`Ollama Setup Instructions`} chatMessageLocation={undefined} /></div>
		<div className=' pl-6'><ChatMarkdownRender string={`1. Download [Ollama](https://ollama.com/download).`} chatMessageLocation={undefined} /></div>
		<div className=' pl-6'><ChatMarkdownRender string={`2. Open your terminal.`} chatMessageLocation={undefined} /></div>
		<div
			className='pl-6 flex items-center w-fit'
			data-tooltip-id='zyntheo-tooltip-ollama-settings'
		>
			<ChatMarkdownRender string={`3. Run \`ollama pull your_model\` to install a model.`} chatMessageLocation={undefined} />
		</div>
		{sayWeAutoDetect && <div className=' pl-6'><ChatMarkdownRender string={`Zyntheo automatically detects locally running models and enables them.`} chatMessageLocation={undefined} /></div>}
	</div>
}


const RedoOnboardingButton = ({ className }: { className?: string }) => {
	const accessor = useAccessor()
	const zyntheoSettingsService = accessor.get('IZyntheoSettingsService')
	return <button
		type='button'
		className={`text-xs text-zyntheo-fg-3 hover:text-zyntheo-fg-1 flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-zyntheo-border-2 bg-zyntheo-bg-1 hover:bg-zyntheo-bg-2 transition-colors ${className ?? ''}`}
		onClick={() => { zyntheoSettingsService.setGlobalSetting('isOnboardingComplete', false) }}
	>
		<Sparkles size={13} />
		See onboarding screen
	</button>

}







export const ToolApprovalTypeSwitch = ({ approvalType, size, desc }: { approvalType: ToolApprovalType, size: "xxs" | "xs" | "sm" | "sm+" | "md", desc: string }) => {
	const accessor = useAccessor()
	const zyntheoSettingsService = accessor.get('IZyntheoSettingsService')
	const voidSettingsState = useSettingsState()
	const metricsService = accessor.get('IMetricsService')

	const onToggleAutoApprove = useCallback((approvalType: ToolApprovalType, newValue: boolean) => {
		zyntheoSettingsService.setGlobalSetting('autoApprove', {
			...zyntheoSettingsService.state.globalSettings.autoApprove,
			[approvalType]: newValue
		})
		metricsService.capture('Tool Auto-Accept Toggle', { enabled: newValue })
	}, [zyntheoSettingsService, metricsService])

	return <>
		<VoidSwitch
			size={size}
			value={voidSettingsState.globalSettings.autoApprove[approvalType] ?? false}
			onChange={(newVal) => onToggleAutoApprove(approvalType, newVal)}
		/>
		{desc ? <span className="text-zyntheo-fg-3 text-xs">{desc}</span> : null}
	</>
}



export const OneClickSwitchButton = ({ fromEditor = 'VS Code', className = '' }: { fromEditor?: TransferEditorType, className?: string }) => {
	const accessor = useAccessor()
	const extensionTransferService = accessor.get('IExtensionTransferService')

	const [transferState, setTransferState] = useState<{ type: 'done', error?: string } | { type: | 'loading' | 'justfinished' }>({ type: 'done' })



	const onClick = async () => {
		if (transferState.type !== 'done') return

		setTransferState({ type: 'loading' })

		const errAcc = await extensionTransferService.transferExtensions(os, fromEditor)

		// Even if some files were missing, consider it a success if no actual errors occurred
		const hadError = !!errAcc
		if (hadError) {
			setTransferState({ type: 'done', error: errAcc })
		}
		else {
			setTransferState({ type: 'justfinished' })
			setTimeout(() => { setTransferState({ type: 'done' }); }, 3000)
		}
	}

	return <>
		<VoidButtonBgDarken className={`w-full p-3 rounded-lg ${className}`} disabled={transferState.type !== 'done'} onClick={onClick}>
			{transferState.type === 'done' ? `Transfer from ${fromEditor}`
				: transferState.type === 'loading' ? <span className='text-nowrap flex flex-nowrap'>Transferring<IconLoading /></span>
					: transferState.type === 'justfinished' ? <AnimatedCheckmarkButton text='Settings Transferred' className='bg-none' />
						: null
			}
		</VoidButtonBgDarken>
		{transferState.type === 'done' && transferState.error ? <WarningBox text={transferState.error} /> : null}
	</>
}


// full settings

// MCP Server component
const MCPServerComponent = ({ name, server }: { name: string, server: MCPServer }) => {
	const accessor = useAccessor();
	const mcpService = accessor.get('IMCPService');

	const zyntheoSettings = useSettingsState()
	const isOn = zyntheoSettings.mcpUserStateOfName[name]?.isOn

	const removeUniquePrefix = (name: string) => name.split('_').slice(1).join('_')

	return (
		<div className="border border-zyntheo-border-2 bg-zyntheo-bg-1 py-3 px-4 rounded-xl my-2">
			<div className="flex items-center justify-between">
				{/* Left side - status and name */}
				<div className="flex items-center gap-2">
					{/* Status indicator */}
					<div className={`w-2 h-2 rounded-full
						${server.status === 'success' ? 'bg-green-500'
							: server.status === 'error' ? 'bg-red-500'
								: server.status === 'loading' ? 'bg-yellow-500'
									: server.status === 'offline' ? 'bg-zyntheo-fg-3'
										: ''}
					`}></div>

					{/* Server name */}
					<div className="text-sm font-medium text-zyntheo-fg-1">{name}</div>
				</div>

				{/* Right side - power toggle switch */}
				<VoidSwitch
					value={isOn ?? false}
					size='xs'
					disabled={server.status === 'error'}
					onChange={() => mcpService.toggleServerIsOn(name, !isOn)}
				/>
			</div>

			{/* Tools section */}
			{isOn && (
				<div className="mt-3">
					<div className="flex flex-wrap gap-2 max-h-32 overflow-y-auto">
						{(server.tools ?? []).length > 0 ? (
							(server.tools ?? []).map((tool: { name: string; description?: string }) => (
								<span
									key={tool.name}
									className="px-2 py-0.5 bg-zyntheo-bg-2 text-zyntheo-fg-3 rounded-sm text-xs"

									data-tooltip-id='zyntheo-tooltip'
									data-tooltip-content={tool.description || ''}
									data-tooltip-class-name='zyntheo-max-w-[300px]'
								>
									{removeUniquePrefix(tool.name)}
								</span>
							))
						) : (
							<span className="text-xs text-zyntheo-fg-3">No tools available</span>
						)}
					</div>
				</div>
			)}

			{/* Command badge */}
			{isOn && server.command && (
				<div className="mt-3">
					<div className="text-xs text-zyntheo-fg-3 mb-1">Command:</div>
					<div className="px-2 py-1 bg-zyntheo-bg-2 text-xs font-mono overflow-x-auto whitespace-nowrap text-zyntheo-fg-2 rounded-sm">
						{server.command}
					</div>
				</div>
			)}

			{/* Error message if present */}
			{server.error && (
				<div className="mt-3">
					<WarningBox text={server.error} />
				</div>
			)}
		</div>
	);
};

// Main component that renders the list of servers
const MCPServersList = () => {
	const mcpServiceState = useMCPServiceState()

	let content: React.ReactNode
	if (mcpServiceState.error) {
		content = <div className="text-zyntheo-fg-3 text-sm mt-2">
			{mcpServiceState.error}
		</div>
	}
	else {
		const entries = Object.entries(mcpServiceState.mcpServerOfName)
		if (entries.length === 0) {
			content = <div className="text-zyntheo-fg-3 text-sm mt-2">
				No servers found
			</div>
		}
		else {
			content = entries.map(([name, server]) => (
				<MCPServerComponent key={name} name={name} server={server} />
			))
		}
	}

	return <div className="my-2">{content}</div>
};

const REQUIRED_DOMAINS = [
	'api.openai.com',
	'api.anthropic.com',
	'generativelanguage.googleapis.com',
	'openrouter.ai',
	'api.github.com',
	'open-vsx.org',
];

const BrowserNetworkSettingsSection = () => {
	const accessor = useAccessor();
	const settingsState = useSettingsState();
	const zyntheoSettingsService = accessor.get('IZyntheoSettingsService');
	const clipboardService = accessor.get('IClipboardService');
	const notificationService = accessor.get('INotificationService');

	const [showDomains, setShowDomains] = useState(false);
	const [copiedDomains, setCopiedDomains] = useState(false);
	const [diagStatus, setDiagStatus] = useState<'idle' | 'running' | 'done'>('idle');
	const [diagResults, setDiagResults] = useState<{ domain: string; ok: boolean; ms: number }[]>([]);

	const browserAutomationLabels: Record<BrowserAutomationMode, string> = {
		browserTab: 'Browser Tab',
		externalBrowser: 'External Browser',
		disabled: 'Disabled',
	};
	const browserAutomationDescs: Record<BrowserAutomationMode, string> = {
		browserTab: 'Connected to Browser Tab',
		externalBrowser: 'Connected to External Browser',
		disabled: 'Browser automation disabled',
	};
	const httpLabels: Record<HttpCompatibilityMode, string> = {
		http2: 'HTTP/2',
		http1_1: 'HTTP/1.1',
		http1_0: 'HTTP/1.0',
	};

	const currentBrowserMode = settingsState.globalSettings.browserAutomation ?? 'browserTab';
	const currentHttpMode = settingsState.globalSettings.httpCompatibilityMode ?? 'http2';

	const handleCopyDomains = async () => {
		try {
			await clipboardService.writeText(REQUIRED_DOMAINS.join('\n'));
			setCopiedDomains(true);
			setTimeout(() => setCopiedDomains(false), 1800);
		} catch {
			notificationService.error('Failed to copy domains to clipboard.');
		}
	};

	const handleRunDiagnostic = async () => {
		setDiagStatus('running');
		const checks = ['https://api.github.com', 'https://open-vsx.org', 'https://openrouter.ai'];
		const results: { domain: string; ok: boolean; ms: number }[] = [];
		for (const url of checks) {
			const start = performance.now();
			try {
				await fetch(url, { method: 'HEAD', mode: 'no-cors' });
				results.push({ domain: new URL(url).hostname, ok: true, ms: Math.round(performance.now() - start) });
			} catch {
				results.push({ domain: new URL(url).hostname, ok: false, ms: Math.round(performance.now() - start) });
			}
		}
		setDiagResults(results);
		setDiagStatus('done');
	};

	return (
		<div className='flex flex-col gap-6'>
			<SettingsPageHeader
				title='Browser & Network'
				description='Configure built-in browser automation, local link handling, and network compatibility.'
			/>

			<SettingsCard>
				<SettingsRow
					title='Browser Automation'
					description={browserAutomationDescs[currentBrowserMode]}
					control={
						<VoidCustomDropdownBox
							options={['browserTab', 'externalBrowser', 'disabled'] as BrowserAutomationMode[]}
							selectedOption={currentBrowserMode}
							onChangeOption={(val) => zyntheoSettingsService.setGlobalSetting('browserAutomation', val)}
							getOptionDisplayName={(val) => browserAutomationLabels[val]}
							getOptionDropdownName={(val) => browserAutomationLabels[val]}
							getOptionsEqual={(a, b) => a === b}
							className='text-xs text-zyntheo-fg-1 bg-zyntheo-bg-1 border border-zyntheo-border-1 rounded-lg px-2.5 py-1'
							arrowPosition='right'
						/>
					}
				/>
				<SettingsRow
					title='Browser Protection'
					description='Prevent Agent from automatically running Browser tools (Preview — preference saved)'
					control={
						<VoidSwitch
							size='xs'
							value={Boolean(settingsState.globalSettings.browserProtection)}
							onChange={(val) => zyntheoSettingsService.setGlobalSetting('browserProtection', val)}
						/>
					}
				/>
				<SettingsRow
					title='Open Local Links in Zyntheo Browser'
					description='Automatically open localhost links in the Browser Tab (Preview — preference saved)'
					control={
						<VoidSwitch
							size='xs'
							value={Boolean(settingsState.globalSettings.openLocalLinksInBrowser)}
							onChange={(val) => zyntheoSettingsService.setGlobalSetting('openLocalLinksInBrowser', val)}
						/>
					}
				/>
			</SettingsCard>

			<div className='flex flex-col gap-2.5'>
				<div className='text-xs font-medium uppercase tracking-wider text-zyntheo-fg-3 px-1'>Network</div>
				<SettingsCard>
					<SettingsRow
						title='HTTP Compatibility Mode'
						description='HTTP/2 is recommended for low-latency streaming. In some corporate proxy and VPN environments, the compatibility mode may need to be lowered.'
						control={
							<VoidCustomDropdownBox
								options={['http2', 'http1_1', 'http1_0'] as HttpCompatibilityMode[]}
								selectedOption={currentHttpMode}
								onChangeOption={(val) => zyntheoSettingsService.setGlobalSetting('httpCompatibilityMode', val)}
								getOptionDisplayName={(val) => httpLabels[val]}
								getOptionDropdownName={(val) => httpLabels[val]}
								getOptionsEqual={(a, b) => a === b}
								className='text-xs text-zyntheo-fg-1 bg-zyntheo-bg-1 border border-zyntheo-border-1 rounded-lg px-2.5 py-1'
								arrowPosition='right'
							/>
						}
					/>
					<SettingsRow
						title='Required Domains'
						description='These domains must be accessible for Zyntheo to function. Add them to your firewall or proxy allowlist.'
						control={
							<div className='flex items-center gap-3 text-xs'>
								<button
									type='button'
									onClick={handleCopyDomains}
									className='text-zyntheo-fg-2 hover:text-zyntheo-fg-1 transition-colors'
								>
									{copiedDomains ? 'Copied!' : 'Copy Domains'}
								</button>
								<button
									type='button'
									onClick={() => setShowDomains(v => !v)}
									className='text-zyntheo-fg-2 hover:text-zyntheo-fg-1 transition-colors'
								>
									{showDomains ? 'Hide' : 'Show'}
								</button>
							</div>
						}
					/>
					{showDomains ? (
						<div className='px-4 py-3 border-b border-zyntheo-border-2 bg-zyntheo-bg-2/40 text-xs font-mono text-zyntheo-fg-2 space-y-1'>
							{REQUIRED_DOMAINS.map(d => <div key={d}>{d}</div>)}
						</div>
					) : null}
					<SettingsRow
						title='Network Diagnostics'
						description='Check network connectivity to all Zyntheo services'
						control={
							<button
								type='button'
								onClick={handleRunDiagnostic}
								disabled={diagStatus === 'running'}
								className='text-xs text-zyntheo-fg-2 hover:text-zyntheo-fg-1 disabled:opacity-50 transition-colors'
							>
								{diagStatus === 'running' ? 'Running...' : 'Run Diagnostic'}
							</button>
						}
					/>
					{diagStatus === 'done' && diagResults.length > 0 ? (
						<div className='px-4 py-3 bg-zyntheo-bg-2/40 text-xs space-y-1'>
							{diagResults.map(r => (
								<div key={r.domain} className='flex items-center justify-between'>
									<span className='font-mono text-zyntheo-fg-2'>{r.domain}</span>
									<span className={r.ok ? 'text-emerald-400' : 'text-red-400'}>
										{r.ok ? `OK (${r.ms} ms)` : 'Unreachable'}
									</span>
								</div>
							))}
						</div>
					) : null}
				</SettingsCard>
			</div>
		</div>
	);
};

const CodeIntelligenceSettingsSection = () => {
	const accessor = useAccessor();
	const settingsState = useSettingsState();
	const zyntheoSettingsService = accessor.get('IZyntheoSettingsService');
	const workspaceContextService = accessor.get('IWorkspaceContextService');
	const commandService = accessor.get('ICommandService');
	const fileService = accessor.get('IFileService');
	const notificationService = accessor.get('INotificationService');

	const gs = settingsState.globalSettings;

	const handleEditIgnoreFile = async () => {
		const folders = workspaceContextService.getWorkspace().folders;
		if (!folders.length) {
			notificationService.info('Open a workspace folder first to edit .zyntheoignore.');
			return;
		}
		const rootUri = folders[0].uri;
		const ignoreUri = rootUri.with({ path: `${rootUri.path.replace(/\/$/, '')}/.zyntheoignore` });
		try {
			const exists = await fileService.exists(ignoreUri);
			if (!exists) {
				await fileService.writeFile(ignoreUri, (await import('../../../../../../../base/common/buffer.js')).VSBuffer.fromString('# Files and folders to exclude from Zyntheo indexing\nnode_modules/\ndist/\n'));
			}
			await commandService.executeCommand('vscode.open', ignoreUri);
		} catch (err) {
			notificationService.error(`Could not open .zyntheoignore: ${String(err)}`);
		}
	};

	return (
		<div className='flex flex-col gap-6'>
			<SettingsPageHeader
				title='Code Intelligence'
				description='Configure Tab autocomplete, auto-imports, codebase indexing, and ignore rules.'
			/>

			<div className='flex flex-col gap-2.5'>
				<div className='text-xs font-medium uppercase tracking-wider text-zyntheo-fg-3 px-1'>Tab</div>
				<SettingsCard>
					<SettingsRow
						title='Zyntheo Tab'
						description='Context-aware, multi-line suggestions around your cursor based on recent edits'
						control={
							<VoidSwitch
								size='xs'
								value={Boolean(gs.enableAutocomplete)}
								onChange={(val) => zyntheoSettingsService.setGlobalSetting('enableAutocomplete', val)}
							/>
						}
					/>
					{gs.enableAutocomplete ? (
						<div className='px-4 py-2.5 border-b border-zyntheo-border-2 bg-zyntheo-bg-2/30'>
							<ModelDropdown featureName={'Autocomplete'} className='text-xs text-zyntheo-fg-3 bg-zyntheo-bg-1 border border-zyntheo-border-1 rounded-lg p-0.5 px-1' />
						</div>
					) : null}
					<SettingsRow
						title='Partial Accepts'
						description='Accept the next word of a suggestion via ⌘→ (Preview — preference saved)'
						control={
							<VoidSwitch
								size='xs'
								value={Boolean(gs.tabPartialAccepts)}
								onChange={(val) => zyntheoSettingsService.setGlobalSetting('tabPartialAccepts', val)}
							/>
						}
					/>
					<SettingsRow
						title='Suggestions While Commenting'
						description='Allow Tab to trigger while in a comment region'
						control={
							<VoidSwitch
								size='xs'
								value={gs.tabSuggestionsWhileCommenting !== false}
								onChange={(val) => zyntheoSettingsService.setGlobalSetting('tabSuggestionsWhileCommenting', val)}
							/>
						}
					/>
					<SettingsRow
						title='Whitespace-Only Suggestions'
						description='Suggest edits like new lines and indentation that modify whitespace only'
						control={
							<VoidSwitch
								size='xs'
								value={Boolean(gs.tabWhitespaceOnlySuggestions)}
								onChange={(val) => zyntheoSettingsService.setGlobalSetting('tabWhitespaceOnlySuggestions', val)}
							/>
						}
					/>
					<SettingsRow
						title='Imports'
						description='Automatically import necessary modules for TypeScript'
						control={
							<VoidSwitch
								size='xs'
								value={gs.tabAutoImportTypeScript !== false}
								onChange={(val) => zyntheoSettingsService.setGlobalSetting('tabAutoImportTypeScript', val)}
							/>
						}
					/>
					<SettingsRow
						title='Auto Import for Python (BETA)'
						description='Enable auto import for Python. This is a beta feature.'
						control={
							<VoidSwitch
								size='xs'
								value={Boolean(gs.tabAutoImportPython)}
								onChange={(val) => zyntheoSettingsService.setGlobalSetting('tabAutoImportPython', val)}
							/>
						}
					/>
					<SettingsRow
						title='Ignored Files'
						description='Glob patterns for files where Zyntheo Tab will not suggest'
						control={
							<input
								type='text'
								value={gs.tabIgnoredFiles ?? ''}
								onChange={(e) => zyntheoSettingsService.setGlobalSetting('tabIgnoredFiles', e.target.value)}
								placeholder='e.g., *.md, **/generated/'
								className='w-56 text-xs px-2.5 py-1.5 rounded-lg bg-zyntheo-bg-2 border border-zyntheo-border-1 text-zyntheo-fg-1 placeholder:text-zyntheo-fg-3 focus:outline-none focus:border-zyntheo-border-focus'
							/>
						}
					/>
				</SettingsCard>
			</div>

			<div className='flex flex-col gap-2.5'>
				<div className='text-xs font-medium uppercase tracking-wider text-zyntheo-fg-3 px-1'>Codebase</div>
				<SettingsCard>
					<SettingsRow
						title='Ignore Files in .zyntheoignore'
						description='Files to exclude from indexing in addition to .gitignore.'
						control={
							<button
								type='button'
								onClick={handleEditIgnoreFile}
								className='text-xs text-zyntheo-fg-2 hover:text-zyntheo-fg-1 transition-colors px-2 py-1 rounded hover:bg-zyntheo-bg-2'
							>
								Edit
							</button>
						}
					/>
					<SettingsRow
						title='Index Repositories for Instant Grep'
						description='Automatically index repositories to speed up Grep searches. All data is stored locally.'
						control={
							<VoidSwitch
								size='xs'
								value={gs.indexRepositoriesForInstantGrep !== false}
								onChange={(val) => zyntheoSettingsService.setGlobalSetting('indexRepositoriesForInstantGrep', val)}
							/>
						}
					/>
				</SettingsCard>
			</div>

			<div className='flex flex-col gap-2.5'>
				<div className='text-xs font-medium uppercase tracking-wider text-zyntheo-fg-3 px-1'>Ignore Files</div>
				<SettingsCard>
					<SettingsRow
						title='Hierarchical Zyntheo Ignore'
						description='Apply .zyntheoignore files to all subdirectories. Changing this setting requires restarting Zyntheo.'
						control={
							<VoidSwitch
								size='xs'
								value={Boolean(gs.hierarchicalZyntheoIgnore)}
								onChange={(val) => zyntheoSettingsService.setGlobalSetting('hierarchicalZyntheoIgnore', val)}
							/>
						}
					/>
					<SettingsRow
						title='Ignore Symlinks in Zyntheo Ignore Search'
						description='Use with caution. Skip symlinks during .zyntheoignore file discovery. Enable only when all .zyntheoignore files are reachable without symlinks. Changing this setting requires restarting Zyntheo.'
						control={
							<VoidSwitch
								size='xs'
								value={Boolean(gs.ignoreSymlinksInZyntheoIgnore)}
								onChange={(val) => zyntheoSettingsService.setGlobalSetting('ignoreSymlinksInZyntheoIgnore', val)}
							/>
						}
					/>
				</SettingsCard>
			</div>
		</div>
	);
};

export const Settings = () => {
	const isDark = useIsDark()
	// ─── sidebar nav ──────────────────────────
	const [selectedSection, setSelectedSection] =
		useState<Tab>('models');

	const navItems: { tab: Tab; label: string; icon: LucideIcon }[] = [
		{ tab: 'models', label: 'Models', icon: Boxes },
		{ tab: 'localProviders', label: 'Local Providers', icon: Cpu },
		{ tab: 'providers', label: 'Main Providers', icon: Cloud },
		{ tab: 'featureOptions', label: 'Feature Options', icon: SlidersHorizontal },
		{ tab: 'browserNetwork', label: 'Browser & Network', icon: Globe },
		{ tab: 'codeIntelligence', label: 'Code Intelligence', icon: Brain },
		{ tab: 'general', label: 'General', icon: Settings2 },
		{ tab: 'mcp', label: 'MCP', icon: Plug },
		{ tab: 'all', label: 'All Settings', icon: LayoutGrid },
	];
	const shouldShowTab = (tab: Tab) => selectedSection === 'all' || selectedSection === tab;
	const accessor = useAccessor()
	const commandService = accessor.get('ICommandService')
	const environmentService = accessor.get('IEnvironmentService')
	const nativeHostService = accessor.get('INativeHostService')
	const settingsState = useSettingsState()
	const zyntheoSettingsService = accessor.get('IZyntheoSettingsService')
	const chatThreadsService = accessor.get('IChatThreadService')
	const notificationService = accessor.get('INotificationService')
	const mcpService = accessor.get('IMCPService')
	const rulesSkillsService = accessor.get('IZyntheoRulesSkillsService')
	const storageService = accessor.get('IStorageService')
	const metricsService = accessor.get('IMetricsService')
	const isOptedOut = useIsOptedOut()

	const onDownload = (t: 'Chats' | 'Settings') => {
		let dataStr: string
		let downloadName: string
		if (t === 'Chats') {
			// Export chat threads
			dataStr = JSON.stringify(chatThreadsService.state, null, 2)
			downloadName = 'zyntheo-chats.json'
		}
		else if (t === 'Settings') {
			// Export user settings
			dataStr = JSON.stringify(zyntheoSettingsService.state, null, 2)
			downloadName = 'zyntheo-settings.json'
		}
		else {
			dataStr = ''
			downloadName = ''
		}

		const blob = new Blob([dataStr], { type: 'application/json' })
		const url = URL.createObjectURL(blob)
		const a = document.createElement('a')
		a.href = url
		a.download = downloadName
		a.click()
		URL.revokeObjectURL(url)
	}


	// Add file input refs
	const fileInputSettingsRef = useRef<HTMLInputElement>(null)
	const fileInputChatsRef = useRef<HTMLInputElement>(null)

	const [s, ss] = useState(0)

	const handleUpload = (t: 'Chats' | 'Settings') => (e: React.ChangeEvent<HTMLInputElement>,) => {
		const files = e.target.files
		if (!files) return;
		const file = files[0]
		if (!file) return

		const reader = new FileReader();
		reader.onload = () => {
			try {
				const json = JSON.parse(reader.result as string);

				if (t === 'Chats') {
					chatThreadsService.dangerousSetState(json as any)
				}
				else if (t === 'Settings') {
					zyntheoSettingsService.dangerousSetState(json as any)
				}

				notificationService.info(`${t} imported successfully!`)
			} catch (err) {
				notificationService.notify({ message: `Failed to import ${t}`, source: err + '', severity: Severity.Error, })
			}
		};
		reader.readAsText(file);
		e.target.value = '';

		ss(s => s + 1)
	}


	return (
		<div className={`@@void-scope ${isDark ? 'dark' : ''}`} style={{ height: '100%', width: '100%', overflow: 'auto' }}>
			<div className="flex flex-col lg:flex-row w-full max-w-[1100px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-10 gap-6 lg:gap-10 mb-24">
				{/* ──────────────  SIDEBAR  ────────────── */}

				<aside className="lg:w-56 w-full shrink-0 lg:sticky lg:top-6 lg:self-start">
					<div className="mb-4 hidden lg:block">
						<div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-zyntheo-fg-3">Settings</div>
					</div>
					<nav className="flex lg:flex-col gap-1 overflow-x-auto lg:overflow-visible pb-1 lg:pb-0 -mx-1 px-1">
						{navItems.map(({ tab, label, icon: Icon }) => {
							const isActive = selectedSection === tab
							return (
								<button
									key={tab}
									onClick={() => {
										if (tab === 'all') {
											setSelectedSection('all');
											window.scrollTo({ top: 0, behavior: 'smooth' });
										} else {
											setSelectedSection(tab);
										}
									}}
									className={`flex items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2 text-sm text-left transition-colors duration-150
										${isActive
											? 'bg-[#0e70c0] text-white font-medium shadow-sm'
											: 'text-zyntheo-fg-2 hover:bg-zyntheo-bg-2 hover:text-zyntheo-fg-1'}
									`}
								>
									<Icon size={16} className='shrink-0 opacity-90' />
									<span>{label}</span>
								</button>
							)
						})}
					</nav>
				</aside>

				{/* ───────────── MAIN PANE ───────────── */}
				<main className="flex-1 min-w-0 select-none">
					<div className='max-w-3xl'>
						<div className='flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-8'>
							<div>
								<h1 className='text-2xl font-semibold tracking-tight text-zyntheo-fg-1'>{`Zyntheo's Settings`}</h1>
								<p className='text-sm text-zyntheo-fg-3 mt-1'>Configure models, providers, and editor behavior.</p>
							</div>
							<ErrorBoundary>
								<RedoOnboardingButton />
							</ErrorBoundary>
						</div>

						<div className='flex flex-col gap-10'>
							{/* Models section (formerly FeaturesTab) */}
							<div className={shouldShowTab('models') ? `` : 'hidden'}>
								<ErrorBoundary>
									<SettingsPageHeader
										title='Models'
										description='Choose which models appear in chat and other features.'
									/>
									<ModelDump />
									<div className='mt-4 rounded-xl border border-zyntheo-border-2 bg-zyntheo-bg-1/70 py-2'>
										<AutoDetectLocalModelsToggle />
										<RefreshableModels />
									</div>
								</ErrorBoundary>
							</div>

							{/* Local Providers section */}
							<div className={shouldShowTab('localProviders') ? `` : 'hidden'}>
								<ErrorBoundary>
									<SettingsPageHeader
										title='Local Providers'
										description='Zyntheo can access any model that you host locally. We automatically detect your local models by default.'
									/>
									<SettingsCard className='mb-4'>
										<div className='p-4 opacity-90'>
											<OllamaSetupInstructions sayWeAutoDetect={true} />
										</div>
									</SettingsCard>
									<ZyntheoProviderSettings providerNames={localProviderNames} />
								</ErrorBoundary>
							</div>

							{/* Main Providers section */}
							<div className={shouldShowTab('providers') ? `` : 'hidden'}>
								<ErrorBoundary>
									<SettingsPageHeader
										title='Main Providers'
										description='Zyntheo can access models from Anthropic, OpenAI, OpenRouter, and more.'
									/>
									<ZyntheoProviderSettings providerNames={nonlocalProviderNames} />
								</ErrorBoundary>
							</div>

							{/* Feature Options section */}
							<div className={shouldShowTab('featureOptions') ? `` : 'hidden'}>
								<ErrorBoundary>
									<SettingsPageHeader
										title='Feature Options'
										description='Tune autocomplete, apply, tools, and editor suggestions.'
									/>

									<div className='flex flex-col gap-4'>
										<ErrorBoundary>
											<SettingsCard>
												<SettingsRow
													title={displayInfoOfFeatureName('Autocomplete')}
													description={
														<span>
															Experimental.{' '}
															<span
																className='hover:brightness-110'
																data-tooltip-id='zyntheo-tooltip'
																data-tooltip-content='We recommend using the largest qwen2.5-coder model you can with Ollama (try qwen2.5-coder:3b).'
																data-tooltip-class-name='zyntheo-max-w-[20px]'
															>
																Only works with FIM models.*
															</span>
														</span>
													}
													control={
														<div className='flex items-center gap-2'>
															<span className='text-zyntheo-fg-3 text-xs pointer-events-none'>{settingsState.globalSettings.enableAutocomplete ? 'Enabled' : 'Disabled'}</span>
															<VoidSwitch
																size='xs'
																value={settingsState.globalSettings.enableAutocomplete}
																onChange={(newVal) => zyntheoSettingsService.setGlobalSetting('enableAutocomplete', newVal)}
															/>
														</div>
													}
												/>
												{settingsState.globalSettings.enableAutocomplete ? (
													<div className='px-4 pb-4'>
														<ModelDropdown featureName={'Autocomplete'} className='text-xs text-zyntheo-fg-3 bg-zyntheo-bg-1 border border-zyntheo-border-1 rounded-lg p-0.5 px-1' />
													</div>
												) : null}
											</SettingsCard>
										</ErrorBoundary>

										<ErrorBoundary>
											<SettingsCard>
												<SettingsRow
													title={displayInfoOfFeatureName('Apply')}
													description='Settings that control the behavior of the Apply button.'
													control={
														<div className='flex items-center gap-2'>
															<span className='text-zyntheo-fg-3 text-xs pointer-events-none'>{settingsState.globalSettings.syncApplyToChat ? 'Same as Chat model' : 'Different model'}</span>
															<VoidSwitch
																size='xs'
																value={settingsState.globalSettings.syncApplyToChat}
																onChange={(newVal) => zyntheoSettingsService.setGlobalSetting('syncApplyToChat', newVal)}
															/>
														</div>
													}
												/>
												{!settingsState.globalSettings.syncApplyToChat ? (
													<div className='px-4 pb-3'>
														<ModelDropdown featureName={'Apply'} className='text-xs text-zyntheo-fg-3 bg-zyntheo-bg-1 border border-zyntheo-border-1 rounded-lg p-0.5 px-1' />
													</div>
												) : null}
												<div className='px-4 pb-4'>
													<FastApplyMethodDropdown />
												</div>
											</SettingsCard>
										</ErrorBoundary>

										<SettingsCard>
											<div className='px-4 pt-4 pb-1'>
												<div className='text-sm font-medium text-zyntheo-fg-1'>Tools</div>
												<div className='text-xs text-zyntheo-fg-3 mt-0.5'>Tools are functions that LLMs can call. Some tools require user approval.</div>
											</div>
											<ErrorBoundary>
												{[...toolApprovalTypes].map((approvalType) => (
													<SettingsRow
														key={approvalType}
														title={`Auto-approve ${approvalType}`}
														control={<ToolApprovalTypeSwitch size='xs' approvalType={approvalType} desc='' />}
													/>
												))}
											</ErrorBoundary>
											<ErrorBoundary>
												<SettingsRow
													title='Fix lint errors'
													control={
														<VoidSwitch
															size='xs'
															value={settingsState.globalSettings.includeToolLintErrors}
															onChange={(newVal) => zyntheoSettingsService.setGlobalSetting('includeToolLintErrors', newVal)}
														/>
													}
												/>
											</ErrorBoundary>
											<ErrorBoundary>
												<SettingsRow
													title='Auto-accept LLM changes'
													control={
														<VoidSwitch
															size='xs'
															value={settingsState.globalSettings.autoAcceptLLMChanges}
															onChange={(newVal) => zyntheoSettingsService.setGlobalSetting('autoAcceptLLMChanges', newVal)}
														/>
													}
												/>
											</ErrorBoundary>
										</SettingsCard>

										<SettingsCard>
											<ErrorBoundary>
												<SettingsRow
													title='Editor'
													description='Settings that control the visibility of Zyntheo suggestions in the code editor.'
													control={
														<div className='flex items-center gap-2'>
															<span className='text-zyntheo-fg-3 text-xs pointer-events-none'>Show suggestions on select</span>
															<VoidSwitch
																size='xs'
																value={settingsState.globalSettings.showInlineSuggestions}
																onChange={(newVal) => zyntheoSettingsService.setGlobalSetting('showInlineSuggestions', newVal)}
															/>
														</div>
													}
												/>
											</ErrorBoundary>
										</SettingsCard>

										<ErrorBoundary>
											<SettingsCard>
												<SettingsRow
													title={displayInfoOfFeatureName('SCM')}
													description='Settings that control the behavior of the commit message generator.'
													control={
														<div className='flex items-center gap-2'>
															<span className='text-zyntheo-fg-3 text-xs pointer-events-none'>{settingsState.globalSettings.syncSCMToChat ? 'Same as Chat model' : 'Different model'}</span>
															<VoidSwitch
																size='xs'
																value={settingsState.globalSettings.syncSCMToChat}
																onChange={(newVal) => zyntheoSettingsService.setGlobalSetting('syncSCMToChat', newVal)}
															/>
														</div>
													}
												/>
												{!settingsState.globalSettings.syncSCMToChat ? (
													<div className='px-4 pb-4'>
														<ModelDropdown featureName={'SCM'} className='text-xs text-zyntheo-fg-3 bg-zyntheo-bg-1 border border-zyntheo-border-1 rounded-lg p-0.5 px-1' />
													</div>
												) : null}
											</SettingsCard>
										</ErrorBoundary>
									</div>
								</ErrorBoundary>
							</div>

							{/* Browser & Network section */}
							<div className={shouldShowTab('browserNetwork') ? `` : 'hidden'}>
								<ErrorBoundary>
									<BrowserNetworkSettingsSection />
								</ErrorBoundary>
							</div>

							{/* Code Intelligence section */}
							<div className={shouldShowTab('codeIntelligence') ? `` : 'hidden'}>
								<ErrorBoundary>
									<CodeIntelligenceSettingsSection />
								</ErrorBoundary>
							</div>

							{/* General section */}
							<div className={`${shouldShowTab('general') ? `` : 'hidden'} flex flex-col gap-8`}>
								<div>
									<ErrorBoundary>
										<SettingsPageHeader
											title='One-Click Switch'
											description='Transfer your editor settings into Zyntheo.'
										/>
										<SettingsCard>
											<SettingsActionGrid>
												<OneClickSwitchButton className='w-full' fromEditor="VS Code" />
												<OneClickSwitchButton className='w-full' fromEditor="Cursor" />
												<OneClickSwitchButton className='w-full' fromEditor="Windsurf" />
											</SettingsActionGrid>
										</SettingsCard>
									</ErrorBoundary>
								</div>

								<div>
									<SettingsPageHeader
										title='Import / Export'
										description={`Transfer Zyntheo's settings and chats in and out of Zyntheo.`}
									/>
									<div className='grid grid-cols-1 sm:grid-cols-2 gap-4'>
										<SettingsCard>
											<div className='px-4 pt-4 pb-2 text-sm font-medium text-zyntheo-fg-1'>Settings</div>
											<div className='flex flex-col gap-2 p-4 pt-0'>
												<input key={2 * s} ref={fileInputSettingsRef} type='file' accept='.json' className='hidden' onChange={handleUpload('Settings')} />
												<VoidButtonBgDarken className='px-4 py-1.5 w-full rounded-lg' onClick={() => { fileInputSettingsRef.current?.click() }}>
													Import Settings
												</VoidButtonBgDarken>
												<VoidButtonBgDarken className='px-4 py-1.5 w-full rounded-lg' onClick={() => onDownload('Settings')}>
													Export Settings
												</VoidButtonBgDarken>
												<ConfirmButton className='px-4 py-1.5 w-full rounded-lg' onConfirm={() => { zyntheoSettingsService.resetState(); }}>
													Reset Settings
												</ConfirmButton>
											</div>
										</SettingsCard>
										<SettingsCard>
											<div className='px-4 pt-4 pb-2 text-sm font-medium text-zyntheo-fg-1'>Chats</div>
											<div className='flex flex-col gap-2 p-4 pt-0'>
												<input key={2 * s + 1} ref={fileInputChatsRef} type='file' accept='.json' className='hidden' onChange={handleUpload('Chats')} />
												<VoidButtonBgDarken className='px-4 py-1.5 w-full rounded-lg' onClick={() => { fileInputChatsRef.current?.click() }}>
													Import Chats
												</VoidButtonBgDarken>
												<VoidButtonBgDarken className='px-4 py-1.5 w-full rounded-lg' onClick={() => onDownload('Chats')}>
													Export Chats
												</VoidButtonBgDarken>
												<ConfirmButton className='px-4 py-1.5 w-full rounded-lg' onConfirm={() => { chatThreadsService.resetState(); }}>
													Reset Chats
												</ConfirmButton>
											</div>
										</SettingsCard>
									</div>
								</div>

								<div>
									<SettingsPageHeader
										title='Built-in Settings'
										description='IDE settings, keyboard settings, and theme customization.'
									/>
									<ErrorBoundary>
										<SettingsCard>
											<SettingsActionGrid>
												<VoidButtonBgDarken className='px-4 py-1.5 rounded-lg' onClick={() => { commandService.executeCommand('workbench.action.openSettings') }}>
													General Settings
												</VoidButtonBgDarken>
												<VoidButtonBgDarken className='px-4 py-1.5 rounded-lg' onClick={() => { commandService.executeCommand('workbench.action.openGlobalKeybindings') }}>
													Keyboard Settings
												</VoidButtonBgDarken>
												<VoidButtonBgDarken className='px-4 py-1.5 rounded-lg' onClick={() => { commandService.executeCommand('workbench.action.selectTheme') }}>
													Theme Settings
												</VoidButtonBgDarken>
												<VoidButtonBgDarken className='px-4 py-1.5 rounded-lg' onClick={() => { nativeHostService.showItemInFolder(environmentService.logsHome.fsPath) }}>
													Open Logs
												</VoidButtonBgDarken>
											</SettingsActionGrid>
										</SettingsCard>
									</ErrorBoundary>
								</div>

								<div>
									<SettingsPageHeader
										title='Metrics'
										description='Very basic anonymous usage tracking helps us keep Zyntheo running smoothly. You may opt out below. Regardless of this setting, Zyntheo never sees your code, messages, or API keys.'
									/>
									<SettingsCard>
										<ErrorBoundary>
											<SettingsRow
												title='Opt-out (requires restart)'
												control={
													<VoidSwitch
														size='xs'
														value={isOptedOut}
														onChange={(newVal) => {
															storageService.store(OPT_OUT_KEY, newVal, StorageScope.APPLICATION, StorageTarget.MACHINE)
															metricsService.capture(`Set metrics opt-out to ${newVal}`, {})
														}}
													/>
												}
											/>
										</ErrorBoundary>
									</SettingsCard>
								</div>

								<div>
									<SettingsPageHeader
										title='AI Instructions'
										description={
											<ChatMarkdownRender inPTag={true} string={`System instructions to include with all AI requests. For project rules and skills, use \`.zyntheo/rules\` and \`.zyntheo/skills\` (same idea as Cursor's \`.cursor/rules\` and \`.cursor/skills\`).`} chatMessageLocation={undefined} />
										}
									/>
									<SettingsCard className='p-4 mb-4'>
										<div className='text-sm text-zyntheo-fg-3 leading-relaxed'>
											Zyntheo automatically loads agent guidance from:
											<ul className='list-disc ml-5 mt-2 space-y-1'>
												<li><code>.zyntheo/rules</code> — persistent project rules (<code>.mdc</code>, <code>.md</code>)</li>
												<li><code>.zyntheo/skills</code> — task skills with a <code>SKILL.md</code></li>
												<li><code>~/.zyntheo/rules</code> and <code>~/.zyntheo/skills</code> — personal rules and skills</li>
											</ul>
										</div>
										<div className='flex flex-wrap gap-2 mt-4'>
											<VoidButtonBgDarken className='px-3 py-1.5 rounded-lg text-sm' onClick={async () => { await rulesSkillsService.revealWorkspaceRulesFolder() }}>
												Open Rules Folder
											</VoidButtonBgDarken>
											<VoidButtonBgDarken className='px-3 py-1.5 rounded-lg text-sm' onClick={async () => { await rulesSkillsService.revealWorkspaceSkillsFolder() }}>
												Open Skills Folder
											</VoidButtonBgDarken>
										</div>
									</SettingsCard>
									<SettingsCard className='p-4'>
										<ErrorBoundary>
											<AIInstructionsBox />
										</ErrorBoundary>
										<div className='mt-4'>
											<ErrorBoundary>
												<div className='flex items-center justify-between gap-3'>
													<div>
														<div className='text-sm font-medium text-zyntheo-fg-1'>Disable system message</div>
														<div className='text-xs text-zyntheo-fg-3 mt-0.5'>
															{`When disabled, Zyntheo will not include anything in the system message except for content you specified above.`}
														</div>
													</div>
													<VoidSwitch
														size='xs'
														value={!!settingsState.globalSettings.disableSystemMessage}
														onChange={(newValue) => {
															zyntheoSettingsService.setGlobalSetting('disableSystemMessage', newValue);
														}}
													/>
												</div>
											</ErrorBoundary>
										</div>
									</SettingsCard>
								</div>
							</div>

							{/* MCP section */}
							<div className={shouldShowTab('mcp') ? `` : 'hidden'}>
								<ErrorBoundary>
									<SettingsPageHeader
										title='MCP'
										description={
											<ChatMarkdownRender inPTag={true} string={`Use Model Context Protocol to provide Agent mode with more tools.`} chatMessageLocation={undefined} />
										}
										action={
											<VoidButtonBgDarken className='px-4 py-1.5 rounded-lg' onClick={async () => { await mcpService.revealMCPConfigFile() }}>
												Add MCP Server
											</VoidButtonBgDarken>
										}
									/>
									<ErrorBoundary>
										<MCPServersList />
									</ErrorBoundary>
								</ErrorBoundary>
							</div>
						</div>
					</div>
				</main>
			</div>
		</div>
	);
}
