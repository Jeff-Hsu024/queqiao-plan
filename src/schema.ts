import {z} from 'zod';
export const status=z.enum(['pending','in_progress','completed','blocked','cancelled']);
const nonempty=(max:number)=>z.string().min(1).max(max).refine(s=>s.trim().length>0,'Must not be blank');
const id=nonempty(128), uuid=z.uuid(), agent=nonempty(128), revision=z.number().int().positive().max(Number.MAX_SAFE_INTEGER);
export const step=z.strictObject({id,desc:nonempty(4096),status});
const unique=(xs:{id:string}[])=>new Set(xs.map(x=>x.id)).size===xs.length;
const steps=z.array(step).max(200).refine(unique,'Duplicate step IDs');
const patch=z.strictObject({id,desc:nonempty(4096).optional(),status:status.optional()}).refine(x=>x.desc!==undefined||x.status!==undefined,'Step patch is empty');
const fields={project:nonempty(256),path:nonempty(4096),worktree:nonempty(4096).nullable(),goal:nonempty(8192),summary:z.string().max(32768),status,steps};
export const createSchema=z.strictObject({...fields,worktree:fields.worktree.default(null),summary:fields.summary.default(''),status:status.default('pending'),steps:steps.default([]),updated_agent:agent});
export const getSchema=z.strictObject({plan_id:uuid});
export const listSchema=z.strictObject({status:status.optional(),project:fields.project.optional(),query:nonempty(4096).optional(),limit:z.number().int().min(1).max(100).default(20),offset:z.number().int().min(0).max(1000000).default(0)});
export const updateSchema=z.strictObject({plan_id:uuid,expected_revision:revision,updated_agent:agent,project:fields.project.optional(),path:fields.path.optional(),worktree:fields.worktree.optional(),goal:fields.goal.optional(),summary:fields.summary.optional(),status:status.optional(),steps:steps.optional(),step_updates:z.array(patch).min(1).max(200).refine(unique,'Duplicate step IDs').optional()}).refine(x=>!(x.steps!==undefined&&x.step_updates!==undefined),'steps and step_updates are mutually exclusive').refine(x=>Object.keys(fields).some(k=>x[k as keyof typeof fields]!==undefined)||x.step_updates!==undefined,'No mutable field provided');
export const deleteSchema=z.strictObject({plan_id:uuid,expected_revision:revision});
export type Plan=z.infer<typeof createSchema>&{plan_id:string,created_at:string,updated_at:string,revision:number};
export class PlanError extends Error{constructor(public code:string,message:string,public current_revision?:number){super(message)}}
export function parse<T>(schema:z.ZodType<T>,input:unknown):T{const r=schema.safeParse(input);if(!r.success)throw new PlanError('VALIDATION',r.error.issues.map(i=>i.path.join('.')+': '+i.message).join('; '));return r.data}
