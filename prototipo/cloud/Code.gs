function parseScenario(text){if(typeof text!=='string'||text.length>2000000)throw Error('Tamaño no válido');const s=JSON.parse(text);if(!s||s.format!=='gestor-prototipo-1'||s.baseCommit!=='d93947a86c2bbbebc25d6ee7dc58d115c00118a1'||!s.demand||!s.changes||!Array.isArray(s.panels)||Object.keys(s.extras||{}).length||s.notes||s.endpoint)throw Error('Escenario incompatible o contiene información docente adicional');for(const c of ['mecanica','mecatronica'])if(!Number.isSafeInteger(s.demand[c])||s.demand[c]<0)throw Error('Demanda inválida');return s;}
/**
 * Reglas del servicio, independientes del adaptador de Google.
 * La lista de operaciones permite crear una copia, listar y leer; no hay
 * borrado ni sobrescritura. La carpeta procede del servidor, nunca del cliente.
 * Dentro del bloqueo se busca el requestId y se compara el resumen del
 * contenido antes de crear. Validar el JSON no modifica el texto almacenado.
 */


const MIME='application/json';
class LibraryError extends Error {
 constructor(code,message,retryable=false){super(message);this.code=code;this.retryable=retryable;}
}
const reject=(message)=>{throw new LibraryError('INVALID_REQUEST',message);};
const publicFile=file=>({id:file.id,name:file.name,createdTime:file.createdTime,size:file.size});

// The adapter owns one fixed folder. Client input never selects a Drive path.
function createLibraryService({folderId,store,digest,withLock}){
 function check(request,fields){
  if(!request||typeof request!=='object'||Array.isArray(request)||
   Object.keys(request).some(key=>!fields.includes(key)))reject('Solicitud de biblioteca no válida.');
 }
 function validate(text){
  if(typeof text!=='string')reject('El escenario debe ser un archivo JSON.');
  try{parseScenario(text);}catch{reject('El archivo no es un escenario válido del Gestor.');}
 }
 function save(request){
  check(request,['action','name','content','requestId']);
  if(typeof request.name!=='string'||!request.name.trim()||request.name.length>160||/[\u0000-\u001f]/.test(request.name))reject('Escribe un nombre para el archivo.');
  if(typeof request.requestId!=='string'||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(request.requestId))reject('Identificador de guardado no válido.');
  validate(request.content);
  const name=request.name.trim().replace(/\.json$/i,'')+'.json';
  const fingerprint=digest(name+'\0'+request.content);
  return withLock(()=>{
   const previous=store.findRequest(request.requestId);
   if(previous){
    if(previous.appProperties?.contentDigest!==fingerprint)
     throw new LibraryError('REQUEST_CONFLICT','Este intento de guardado ya corresponde a otro contenido.');
    return {file:publicFile(previous)};
   }
   // Preserve the exact text: validation never reserializes the document.
   return {file:publicFile(store.create({name,content:request.content,
    appProperties:{gestorRequest:request.requestId,contentDigest:fingerprint}}))};
  });
 }
 function list(request){
  check(request,['action','cursor']);
  if(request.cursor!==undefined&&(typeof request.cursor!=='string'||request.cursor.length>4096))reject('Página de biblioteca no válida.');
  const page=store.list(request.cursor||undefined);
  return {files:(page.files||[]).map(publicFile),nextCursor:page.nextPageToken||null};
 }
 function read(request){
  check(request,['action','id']);
  if(typeof request.id!=='string'||!/^[a-zA-Z0-9_-]+$/.test(request.id))reject('Archivo no válido.');
  const file=store.metadata(request.id);
  // Check membership before reading bytes, even if the owner can access more.
  if(file.trashed||file.mimeType!==MIME||!file.parents?.includes(folderId))
   throw new LibraryError('NOT_FOUND','El archivo no pertenece a esta biblioteca.');
  const content=store.readText(request.id);validate(content);
  return {file:publicFile(file),content};
 }
 return {dispatch(request){
  if(request?.action==='save')return save(request);
  if(request?.action==='list')return list(request);
  if(request?.action==='read')return read(request);
  reject('La biblioteca solo permite guardar, consultar y abrir.');
 }};
}

/**
 * Adaptador de Apps Script, ejecutado con la cuenta propietaria del servicio.
 * Google concede un permiso amplio; el código limita el acceso a la carpeta
 * fija y comprueba pertenencia antes de leer bytes de un archivo.
 * Los visitantes reciben solo los datos públicos de la operación, sin tokens.
 * Los comentarios de esta entrega no cambian el comportamiento ya desplegado.
 */
// This service must be deployed by the owner of the designated folder.
const LIBRARY_FOLDER_ID='CONFIGURAR_CARPETA_INDEPENDIENTE';
const LIBRARY_FILE_FIELDS='id,name,createdTime,size,appProperties';

function libraryService_(){
 if(LIBRARY_FOLDER_ID==='CONFIGURAR_CARPETA_INDEPENDIENTE')throw Error('Configura una carpeta independiente');
 const query="'"+LIBRARY_FOLDER_ID+"' in parents and trashed = false";
 const store={
  findRequest(id){
   const page=Drive.Files.list({q:query+" and appProperties has { key='gestorRequest' and value='"+id+"' }",
    fields:'files('+LIBRARY_FILE_FIELDS+')',pageSize:1});
   return page.files?.[0]||null;
  },
  create({name,content,appProperties}){
   const blob=Utilities.newBlob(content,'application/json',name);
   return Drive.Files.create({name,mimeType:'application/json',parents:[LIBRARY_FOLDER_ID],appProperties},blob,{fields:LIBRARY_FILE_FIELDS});
  },
  list(pageToken){
   return Drive.Files.list({q:query+" and mimeType = 'application/json'",pageSize:50,...(pageToken?{pageToken}:{}),
    orderBy:'createdTime desc',fields:'nextPageToken,files('+LIBRARY_FILE_FIELDS+')'});
  },
  metadata(id){return Drive.Files.get(id,{fields:LIBRARY_FILE_FIELDS+',parents,mimeType,trashed'});},
  readText(id){return DriveApp.getFileById(id).getBlob().getDataAsString('UTF-8');}
 };
 return createLibraryService({folderId:LIBRARY_FOLDER_ID,store,
  digest:text=>Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,text,Utilities.Charset.UTF_8)
   .map(value=>(value&255).toString(16).padStart(2,'0')).join(''),
  withLock:callback=>{
   const lock=LockService.getScriptLock();
   if(!lock.tryLock(1500))throw new LibraryError('BUSY','La biblioteca está ocupada. Reintentando…',true);
   try{return callback();}finally{lock.releaseLock();}
  }});
}

function doPost(event){
 let reply;
 try{
  const request=JSON.parse(event?.postData?.contents||'null');
  reply={ok:true,...libraryService_().dispatch(request)};
 }catch(error){
  const known=error instanceof LibraryError;
  reply={ok:false,error:{code:known?error.code:'UNAVAILABLE',
   message:known?error.message:'No se pudo contactar con la biblioteca. Tu escenario sigue abierto.',
   retryable:known?error.retryable:true}};
 }
 return ContentService.createTextOutput(JSON.stringify(reply)).setMimeType(ContentService.MimeType.JSON);
}

function doGet(){
 return ContentService.createTextOutput(JSON.stringify({service:'gestor-library',version:1}))
  .setMimeType(ContentService.MimeType.JSON);
}
