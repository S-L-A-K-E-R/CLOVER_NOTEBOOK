import sample from "./signals.ccnb?raw"
import {defaults,newDoc,uid,type Workspace,type Settings,type Doc} from "./model"

export function starter():Workspace{
  const notebook=newDoc("signals.ccnb",sample);
  const main=newDoc("main.c");
  const header=newDoc("utils.h",`#ifndef UTILS_H
#define UTILS_H

static inline double clamp(double x, double min, double max) {
    return x < min ? min : (x > max ? max : x);
}

#endif
`);
  return {files:[notebook,main,header],tabs:[notebook.id,main.id],active:notebook.id,name:"My workspace"};
}
export type Snapshot={when:number;file:Doc;id:string}
export type Saved={workspace:Workspace;settings:Settings;versions:Snapshot[]};
export function backup(versions:Snapshot[],file:Doc){
  const copy={id:uid(),when:Date.now(),file};
  return [copy,...versions].slice(0,20);
}
let db:IDBDatabase;
export async function restore():Promise<Saved>{
  db=await new Promise<IDBDatabase>((resolve,reject)=>{
    const req=indexedDB.open("clover-notebook-v1",1);
    req.onupgradeneeded=()=>req.result.createObjectStore("workbench");
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
  });
  const result=await new Promise<Saved|undefined>((resolve,reject)=>{
    const req=db.transaction("workbench").objectStore("workbench").get("current");
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
  });
  if(!result)return {workspace:starter(),settings:defaults,versions:[]};
  return {...result,settings:{...defaults,...result.settings}};
}
export function persist(data:Saved){
  return new Promise<void>((resolve,reject)=>{
    const tx=db.transaction("workbench","readwrite");
    tx.oncomplete=()=>resolve();
    tx.onabort=()=>reject(tx.error);
    tx.objectStore("workbench").put(data,"current");
  });
}
