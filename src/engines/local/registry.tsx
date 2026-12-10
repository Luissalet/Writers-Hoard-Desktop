import LocalRuntimeErrorBoundary from './LocalRuntimeErrorBoundary';
import LocalToolPendingBoundary from './LocalToolPendingBoundary';
import LocalToolFocusHost from './LocalToolFocusHost';
import LocalToolContextMenuHost from './LocalToolContextMenuHost';
import LocalToolTutorialHost from './LocalToolTutorialHost';
import {useLocalToolAudioLifecycle} from './useLocalToolAudioLifecycle';
import {useRichProseHostContext} from './RichProseEditor';
import {LocalToolUndoBoundary} from './LocalToolUndoBoundary';
import {registerAnchorAdapter,navigateTo} from '@/engines/_shared/anchoring';
import {useLocation} from 'react-router-dom';
import SourceToolWorkspace from './documents/SourceToolWorkspace';
import {useMemo} from 'react';
import {useLiveQuery} from 'dexie-react-hooks';
import {resolveProjectLocalTool} from './releases';
import {useTranslation} from '@/i18n/useTranslation';
import {localToolReleaseMessage} from './releaseCopy';
import {readLocalToolState} from './clientContract';
import {validateLocalToolRelease,type LocalToolReleaseManifest} from './releaseFormat.mjs';
import {Puzzle} from 'lucide-react';
import {getEngine,registerEngine,type EngineDefinition} from '@/engines/_registry';
import {registerLocaleStrings} from '@/i18n/useTranslation';
import {useWorldEraScope} from '@/services/worldEras/hooks';
import {prepareLocalToolDefinitions,localToolEngineId} from './definitions';
import type {LocalReleaseMetadata} from './releaseMetadata';
import {usePaneNavigate} from '@/engines/_shared/usePaneNavigate';
import {useEnginePane} from '@/engines/_shared/EnginePaneContext';
import {db} from '@/db';
import {defineLocalTool,type LocalToolDefinition} from './sdk';
import {createLocalToolClient} from './storage';
// A function declaration is hoisted, so the registry also works when an import cycle calls into this module before its body has run.
function localSources(){return (localSources as unknown as {map?:Map<string,string>}).map??=new Map<string,string>();}
export {localToolEngineId} from './definitions';
/** Source extensions are trusted application code. This registry is an
 * integration adapter, never an isolation boundary for third-party code. */
export function registerLocalToolModules(modules:Record<string,unknown>,manifests:Record<string,unknown>={}):EngineDefinition[]{
  const seen=new Set<string>(),prepared=Object.entries(modules).map(([path,module])=>{
    if(!module||typeof module!=='object'||!('default'in module))throw new Error('local_tool_default_export_required');
    const source=(module as {default:LocalToolDefinition}).default;if(source.apiVersion!==1)throw new Error('local_tool_api_version');const definition=source;
    let manifest:LocalToolReleaseManifest|undefined;const releasePath=path.match(/^\.\/installed\/([^/]+)\/versions\/([a-f0-9]{64})\/module\.tsx$/);if(releasePath){const value=manifests[path.replace(/module\.tsx$/,'release.json')];validateLocalToolRelease(value);if(value.namespace!==definition.namespace||value.namespace!==releasePath[1]||value.contentHash!==releasePath[2])throw Error('local_tool_release_path_mismatch');manifest=value;}const identity=manifest?`${definition.namespace}:${manifest.contentHash}`:definition.namespace;
    if(!manifest&&path!==`./installed/${definition.namespace}/module.tsx`||seen.has(identity)||localSources().has(identity)&&localSources().get(identity)!==path)throw new Error('local_tool_namespace_collision');
    const id=localToolEngineId(definition.namespace);if(getEngine(id)&&![...localSources().keys()].some(key=>key===definition.namespace||key.startsWith(definition.namespace+':')))throw new Error('local_tool_engine_collision');seen.add(identity);return {definition,release:manifest,origin:{kind:'compiled' as const,path}};
  });
  return prepareLocalToolRegistrations(prepared).publish();
}

export interface LocalToolRegistration {definition:LocalToolDefinition;release?:LocalReleaseMetadata;origin:{kind:'compiled';path:string}|{kind:'runtime';packageHash:string;namespace:string}}
/** Everything that can inspect author data runs before persistence/publication. */
export function prepareLocalToolRegistrations(entries:LocalToolRegistration[]){
 const seen=new Set<string>();
 const prepared=entries.map(entry=>{
  const definition=defineLocalTool(entry.definition),manifest=entry.release?structuredClone(entry.release):undefined;
  if(manifest&&manifest.namespace!==definition.namespace)throw Error('local_tool_release_namespace_mismatch');
  for(const asset of Object.values(definition.assets??{}))if(manifest&&!manifest.files.some(file=>file.path===asset.path))throw Error('local_asset_file_not_in_release');
  const identity=manifest?`${definition.namespace}:${manifest.contentHash}`:definition.namespace,path=entry.origin.kind==='compiled'?entry.origin.path:JSON.stringify(entry.origin);
  if(seen.has(identity)||localSources().has(identity)&&localSources().get(identity)!==path)throw Error('local_tool_namespace_collision');
  const id=localToolEngineId(definition.namespace);if(getEngine(id)&&![...localSources().keys()].some(key=>key===definition.namespace||key.startsWith(definition.namespace+':')))throw Error('local_tool_engine_collision');
  seen.add(identity);return {path,definition,id,manifest,identity};
 });
 const publishDefinitions=prepareLocalToolDefinitions(prepared.map(({definition,manifest})=>({definition,manifest})));
 const handles=prepared.map(({path,definition,id,identity})=>{
    function LocalToolEngine({projectId}:{projectId:string}){const {locale}=useTranslation(),location=useLocation(),query=new URLSearchParams(location.search),documentId=query.get('instance')||query.get('document')||undefined,legacy=query.get('legacy')==='1',blockId=query.get('block');const scope=useWorldEraScope(projectId),navigate=usePaneNavigate(),openBeside=useEnginePane()?.openBeside,record=useLiveQuery(async()=>({project:await db.projects.get(projectId)}),[projectId]);let selected:LocalToolDefinition|undefined,error='';if(record)try{if(!record.project)throw Error('project_missing');selected=resolveProjectLocalTool(definition.namespace,record.project);if(!selected.document||legacy)readLocalToolState(record.project,selected,scope.eraId);}catch(reason){error=reason instanceof Error?reason.message:String(reason);}const releaseHash=record?.project?.localToolInstallations?.[definition.namespace]?.contentHash??null;const client=useMemo(()=>selected?createLocalToolClient(projectId,selected,{eraId:scope.eraId,navigate,openBeside,requireSelectedRelease:true,releaseHash}):undefined,[projectId,selected,scope.eraId,navigate,openBeside,releaseHash]);useLocalToolAudioLifecycle(client?.audio);const richContext=useRichProseHostContext({view:'editor',canEdit:true,scope},client,selected?(record?.project?.localToolContracts?.[selected.namespace]??selected.codec):undefined);if(!record)return <p className="p-5">{locale==='es'?'Abriendo herramienta local…':'Opening source tool…'}</p>;if(!selected||!client||error)return <section role="alert" className="space-y-2 p-5"><h2 className="font-display text-xl">{definition.name[locale==='es'?'es':'en']}</h2><p>{localToolReleaseMessage(error,locale)}</p></section>;if(selected.document&&!legacy)return <SourceToolWorkspace projectId={projectId} definition={selected} eraId={scope.eraId} documentId={documentId} blockId={blockId?.trim()?blockId:undefined} navigate={navigate} releaseHash={releaseHash}/>;const Component=selected.component;return <LocalRuntimeErrorBoundary key={`${projectId}:era:${scope.eraId??'base'}:release:${record.project?.localToolInstallations?.[definition.namespace]?.contentHash??'development'}`} namespace={selected.namespace} contentHash={releaseHash}><LocalToolPendingBoundary><LocalToolUndoBoundary><LocalToolFocusHost context={richContext} releaseHash={releaseHash} identity={client} namespace={selected.namespace}>{(focusContext,focusControl)=><>{focusControl}<LocalToolTutorialHost definition={selected} context={focusContext} releaseHash={releaseHash} identity={client}>{tutorialContext=><LocalToolContextMenuHost client={client} context={tutorialContext} releaseHash={releaseHash} identity={client}>{menuContext=><Component key={`${projectId}:era:${scope.eraId??'base'}:release:${record.project?.localToolInstallations?.[definition.namespace]?.contentHash??'development'}`} projectId={projectId} client={client} context={menuContext}/>}</LocalToolContextMenuHost>}</LocalToolTutorialHost></>}</LocalToolFocusHost></LocalToolUndoBoundary></LocalToolPendingBoundary></LocalRuntimeErrorBoundary>;}
    const engine:EngineDefinition={id,name:definition.name.en,description:definition.description.en,icon:Puzzle,category:'creative',tables:{},component:LocalToolEngine,countProjectItems:async projectId=>{const project=await db.projects.get(projectId);return(project?.sourceToolDocuments??[]).filter(row=>row.namespace===definition.namespace).length+(project?.localToolStates?.[definition.namespace]?1:0);}};
    const localeBundle={en:{[`engines.${id}.name`]:definition.name.en,[`engines.${id}.description`]:definition.description.en},es:{[`engines.${id}.name`]:definition.name.es,[`engines.${id}.description`]:definition.description.es}};
    const adapter:Parameters<typeof registerAnchorAdapter>[0]|undefined=definition.document?{engineId:id,supportsTextRange:false,getEngineChipLabel:()=>definition.name.en,getEntityTitle:async documentId=>{const projects=await db.projects.toArray();return projects.flatMap(project=>project.sourceToolDocuments??[]).find(row=>row.id===documentId&&row.namespace===definition.namespace)?.title??null;},navigateToEntity:(documentId,projectId,navigate)=>{if(projectId)(navigate??navigateTo)(`/project/${encodeURIComponent(projectId)}/${id}?document=${encodeURIComponent(documentId)}`);}}:undefined;
    return {engine,localeBundle,adapter,path,identity};
 });
 let published=false;
 return {publish(){
  if(!published){
   // Trusted prebuilt maps/strings only: no author calls, validation or await.
   publishDefinitions();
   for(const item of handles){registerLocaleStrings(item.localeBundle);localSources().set(item.identity,item.path);registerEngine(item.engine);if(item.adapter)registerAnchorAdapter(item.adapter);}
   published=true;
  }
  return handles.map(item=>item.engine);
 }};
}
