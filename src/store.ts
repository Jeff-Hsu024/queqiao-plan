import Database from 'better-sqlite3';
import {randomUUID} from 'node:crypto';
import {mkdirSync} from 'node:fs';
import {dirname} from 'node:path';
import {createSchema,getSchema,listSchema,updateSchema,deleteSchema,parse,PlanError,type Plan} from './schema.js';
type Row=Omit<Plan,'steps'>&{steps:string,workspace_id:string};
function decode(row:Row):Plan{const {workspace_id,steps,...rest}=row;return {...rest,steps:JSON.parse(steps)}}
export class PlanStore{
 private db:Database.Database;
 constructor(file:string){
  if(file!==':memory:')mkdirSync(dirname(file),{recursive:true});
  this.db=new Database(file,{timeout:5000});
  try{this.db.pragma('journal_mode = WAL');this.db.pragma('busy_timeout = 5000');
  this.db.transaction(()=>{const v=this.db.pragma('user_version',{simple:true});if(v===0){this.db.exec(`
   CREATE TABLE plans(
    plan_id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL, project TEXT NOT NULL, path TEXT NOT NULL, worktree TEXT,
    goal TEXT NOT NULL, summary TEXT NOT NULL DEFAULT '', status TEXT NOT NULL CHECK(status IN ('pending','in_progress','completed','blocked','cancelled')),
    steps TEXT NOT NULL CHECK(json_valid(steps) AND json_type(steps)='array'),
    created_at TEXT NOT NULL, updated_at TEXT NOT NULL, updated_agent TEXT NOT NULL, revision INTEGER NOT NULL CHECK(revision>=1)
   );
   CREATE INDEX plans_workspace_updated ON plans(workspace_id,updated_at DESC,plan_id);
   CREATE INDEX plans_workspace_project ON plans(workspace_id,project);
   CREATE INDEX plans_workspace_status ON plans(workspace_id,status);
   PRAGMA user_version=1;
  `)}else if(v!==1)throw new Error('Unsupported database schema version')}).immediate();
  }catch(e){this.db.close();throw e}
 }
 close(){this.db.close()}
 private read(w:string,id:string):Plan{const row=this.db.prepare('SELECT * FROM plans WHERE workspace_id=? AND plan_id=?').get(w,id) as Row|undefined;if(!row)throw new PlanError('NOT_FOUND','Plan not found');return decode(row)}
 get(w:string,id:string){return this.read(w,parse(getSchema,{plan_id:id}).plan_id)}
 create(w:string,input:unknown):Plan{
  const v=parse(createSchema,input),now=new Date().toISOString(),p:Plan={...v,plan_id:randomUUID(),created_at:now,updated_at:now,revision:1};
  this.db.prepare('INSERT INTO plans(plan_id,workspace_id,project,path,worktree,goal,summary,status,steps,created_at,updated_at,updated_agent,revision) VALUES(@plan_id,@workspace_id,@project,@path,@worktree,@goal,@summary,@status,@steps,@created_at,@updated_at,@updated_agent,@revision)').run({...p,workspace_id:w,steps:JSON.stringify(p.steps)});return p
 }
 list(w:string,input:unknown){
  const v=parse(listSchema,input),where=['workspace_id=?'],params:(string|number)[]=[w];
  if(v.project!==undefined){where.push('project=?');params.push(v.project)}
  if(v.status!==undefined){where.push('status=?');params.push(v.status)}
  if(v.query!==undefined){where.push("(instr(lower(project),lower(?))>0 OR instr(lower(path),lower(?))>0 OR instr(lower(coalesce(worktree,'')),lower(?))>0 OR instr(lower(goal),lower(?))>0 OR instr(lower(summary),lower(?))>0)");params.push(...Array(5).fill(v.query))}
  const clause=where.join(' AND ');
  return this.db.transaction(()=>{const total=(this.db.prepare('SELECT count(*) AS n FROM plans WHERE '+clause).get(...params) as {n:number}).n;
  const plans=this.db.prepare('SELECT plan_id,project,path,worktree,goal,summary,status,created_at,updated_at,updated_agent,revision FROM plans WHERE '+clause+' ORDER BY updated_at DESC,plan_id ASC LIMIT ? OFFSET ?').all(...params,v.limit,v.offset);return {total,limit:v.limit,offset:v.offset,plans}})()
 }
 update(w:string,input:unknown):Plan{
  const v=parse(updateSchema,input);
  return this.db.transaction(()=>{const p=this.read(w,v.plan_id);if(p.revision!==v.expected_revision)throw new PlanError('REVISION_CONFLICT','Plan was updated; fetch current revision',p.revision);
  const {plan_id,expected_revision,step_updates,...changes}=v;
  const next:Plan={...p,...changes,updated_at:new Date().toISOString(),revision:p.revision+1};
  if(step_updates){const byId=new Map(next.steps.map(s=>[s.id,s]));for(const patch of step_updates){const old=byId.get(patch.id);if(!old)throw new PlanError('VALIDATION','Unknown step ID: '+patch.id);byId.set(patch.id,{...old,...patch})}next.steps=Array.from(byId.values())}
  const r=this.db.prepare('UPDATE plans SET project=@project,path=@path,worktree=@worktree,goal=@goal,summary=@summary,status=@status,steps=@steps,updated_at=@updated_at,updated_agent=@updated_agent,revision=@revision WHERE workspace_id=@workspace_id AND plan_id=@plan_id AND revision=@expected_revision').run({...next,steps:JSON.stringify(next.steps),workspace_id:w,expected_revision});
  if(r.changes!==1)throw new PlanError('REVISION_CONFLICT','Plan was updated');return next}).immediate()
 }
 delete(w:string,input:unknown){const v=parse(deleteSchema,input);return this.db.transaction(()=>{const p=this.read(w,v.plan_id);if(p.revision!==v.expected_revision)throw new PlanError('REVISION_CONFLICT','Plan was updated; fetch current revision',p.revision);this.db.prepare('DELETE FROM plans WHERE workspace_id=? AND plan_id=? AND revision=?').run(w,v.plan_id,v.expected_revision);return {plan_id:v.plan_id,deleted:true}}).immediate()}
}
