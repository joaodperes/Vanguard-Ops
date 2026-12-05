/** Shapes for the TS-authored loadout catalogs. Metadata validation does
 * not imply that new tactical effects or perks have implemented gameplay.
 */
import {z} from "zod";
import {MAX_PLAYER_LEVEL} from "./progression";
const name=z.string().min(1);
const level=z.number().int().min(1).max(MAX_PLAYER_LEVEL);
export const PERKS_SCHEMA=z.array(z.strictObject({
  id:z.string().regex(/^[a-z][a-z0-9_:-]*$/),
  name,description:name,icon:name,unlockLevel:level,
})).min(1).superRefine((items,ctx)=>{
  const seen=new Set<string>();
  items.forEach((item,i)=>{
    if(seen.has(item.id))ctx.addIssue({code:"custom",path:[i,"id"],message:"Duplicate perk ID"});
    seen.add(item.id);
    if(i>0&&item.unlockLevel<items[i-1].unlockLevel)
      ctx.addIssue({code:"custom",path:[i,"unlockLevel"],message:"Perks must be ordered by unlock level"});
  });
});
export const EQUIPMENT_SCHEMA=z.array(z.strictObject({
  id:z.string().regex(/^[a-z][a-z0-9_:-]*$/),
  unlockLevel:level,name,
  type:z.enum(["blast","flash","taser","mine","knife","cover","poison","smoke","stim"]),
  charges:z.number().int().min(1),
  cooldownMs:z.number().finite().nonnegative(),
  radius:z.number().finite().nonnegative(),
  damage:z.number().finite().nonnegative(),
  description:name,
})).min(1).superRefine((items,ctx)=>{
  const seen=new Set<string>();
  items.forEach((item,i)=>{
    if(seen.has(item.id))ctx.addIssue({code:"custom",path:[i,"id"],message:"Duplicate equipment ID"});
    seen.add(item.id);
  });
});
