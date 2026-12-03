'use strict';
importScripts("motor-planeacion.js?v=1.2.9");
self.onmessage=e=>{try{let {mode,db,changes,demand,extras}=e.data;let after=GestorEngine.solve(db,changes,demand);if(mode==='compare'){let before=GestorEngine.solve(db,{},demand);self.postMessage({before,after,beforeAudit:GestorEngine.audit(GestorEngine.model(db),extras),afterAudit:GestorEngine.audit(GestorEngine.model(db,changes),extras)});}else self.postMessage(after);}catch(e){self.postMessage({error:e.message});}};
