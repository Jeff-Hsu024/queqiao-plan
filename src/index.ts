import {z} from 'zod';
import {join} from 'node:path';
import {homedir} from 'node:os';
import {PlanStore} from './store.js';
import {createSchema,listSchema,getSchema,updateSchema,deleteSchema,PlanError,parse} from './schema.js';
const id='dev.queqiao.plan',version='0.1.0',displayName='Queqiao Plan';
type Context={workspaceId:string};
let store:PlanStore|undefined;
function getStore(){return store??=new PlanStore(process.env.QUEQIAO_PLAN_DB??join(process.env.QUEQIAO_DATA_DIR??join(process.env.LOCALAPPDATA??join(homedir(),'.local','share'),'Queqiao','data'),'plan','plans.db'))}
function tool(name:string,description:string,inputSchema:z.ZodObject,risk:'read'|'write',call:(s:PlanStore,w:string,input:any)=>unknown,destructive=false){
 const wireSchema=inputSchema.safeExtend({workspaceId:z.string().min(1).optional()});
 return {name,title:name.replaceAll('_',' '),description,inputSchema:wireSchema,requiredCapabilities:risk==='read'?['workspace:read']:['workspace:read','workspace:write'],risk,annotations:{readOnlyHint:risk==='read',destructiveHint:destructive,openWorldHint:false,idempotentHint:risk==='read'},async execute(input:unknown,ctx:Context){try{const {workspaceId,...v}=parse(wireSchema,input);if(!ctx.workspaceId|| (workspaceId!==undefined&&workspaceId!==ctx.workspaceId))throw new PlanError('VALIDATION','Workspace context mismatch');return {status:'SUCCEEDED',result:call(getStore(),ctx.workspaceId,v)}}catch(e){return {status:'FAILED',error:e instanceof PlanError?{code:e.code,message:e.message,...(e.current_revision!==undefined?{current_revision:e.current_revision}:{})}:{code:'STORAGE_ERROR',message:'Plan storage operation failed'}}}}}
}
export const definitions=[
 tool('plan_create','Create a durable plan. Include project name, project path, goal and updated_agent. Optional worktree, inline summary or handoff file path, status and steps.',createSchema,'write',(s,w,v)=>s.create(w,v)),
 tool('plan_list','List plans in the current workspace, optionally by project, status or literal query. Returns summaries without steps. Use plan_get to resume.',listSchema,'read',(s,w,v)=>s.list(w,v)),
 tool('plan_get','Read a full durable plan by plan_id, including steps, handoff summary and revision.',getSchema,'read',(s,w,v)=>s.get(w,v.plan_id)),
 tool('plan_update','Update fields or patch existing steps by ID; use expected_revision from plan_get. steps replaces the list; step_updates patches selected steps. On REVISION_CONFLICT fetch again.',updateSchema,'write',(s,w,v)=>s.update(w,v)),
 tool('plan_delete','Permanently delete a plan by plan_id and expected_revision.',deleteSchema,'write',(s,w,v)=>s.delete(w,v),true)
];
export const manifest={id,version,displayName,host:{kind:'worker'},ordering:{requires:[],before:[],after:[]},contributions:definitions.map(d=>({operation:'register',tool:d.name,visibility:'public',title:d.title,description:d.description,inputSchema:z.toJSONSchema(d.inputSchema,{io:'input'}),requiredCapabilities:d.requiredCapabilities,risk:d.risk,annotations:d.annotations}))};
export const queqiaoExtension={manifest:{id,version,displayName,supportedEnvironments:['windows','linux','darwin']},activate(api:{registerTool(d:typeof definitions[number]):void}){for(const d of definitions)api.registerTool(d)},dispose(){store?.close();store=undefined}};
export default queqiaoExtension;
