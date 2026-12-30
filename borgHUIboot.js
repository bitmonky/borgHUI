/************************************************************
 *  CONFIG INPUTS (append real values above this line)
 ************************************************************/

// Example of what you will append dynamically:
//
//   var MODE        = "mobile";        // or "PC"
//   var ROOT_DOMAIN = "bitmonky.com";
//   var SERVICE_HOST = "your.portal.host";
//   var NET_PORT     = 8080;
//   var PIN          = "TEST_PIN_2x49fg16";
//
// You can append these from PHP, Node, or your template engine.
// Everything below uses these injected globals.

/************************************************************
 *  RUNTIME STATE
 ************************************************************/

var hasAccount  = false;
var qryAction   = 'not set';
var borgMUID    = null;
var borgNic     = null;
var borgIcon    = null;
var borgChanId  = null;
var chatSpot    = null;
var videoFObj   = null;
var mailCache   = [];
var availShells = null;

var service = {
  host     : SERVICE_HOST,
  port     : "",
  endPoint : "/whzon/gold/netWalletAPI.php"
};

const evt = new EventSource("/borgEvents");

evt.addEventListener("upload-progress", (e) => {
  const msg = JSON.parse(e.data);
  console.log("progress:", msg);
});

evt.addEventListener("borg-event", (e) => {
  const msg = JSON.parse(e.data);
  handleBorgMsg(msg);
});
let atTop = false;
function noenter() {
  return !(window.event && window.event.keyCode == 13);
}

function handleBorgMsg(msg){
  console.log(`handleBorgMsg():: msg`,msg);
  if (msg.req && msg.req.indexOf('gjex') === 0) {
    gjexHandleBorgEvent(msg);
    return;
  }
  if (msg.req === 'dogeAccountUpdate') {
    doUpdateDogeBalance(msg.doge || msg);
    return;
  }

  if (msg.req === 'updateUpload'){
    doUpdateUpload(msg);
    return;
  }
  if (msg.req === 'updateMailCache'){
    mailCache = msg.mailCache;
    return;
  }
  if (msg.req === 'postNewBorgChat'){
    doPostNewBorgChat(msg);
    return;
  }
  if (msg.req === 'addNewChannelUser'){
    doAddNewChannelUser(msg.msg);
    return;
  }
  if (msg.req === 'openBorgChannel'){
    doOpenBorgChannel(msg.msg);
    return;
  }
  if (msg.req === 'postChannelSearch'){
    doPostChannelSearch(msg.html);
    return;
  }
  if (msg.req === 'createBorgChannel'){
    msg.data.users.push({muid:borgMUID,nic:borgNic,icon:borgIcon});
    console.log('createBorgChannel:: created',msg.data);
    doOpenBorgChannelById(msg.data.chanID);
    return;
  }
  if (msg.req === 'createBorgMemory'){
    alert(msg.msg);
    return;
  }
  if (msg.req === 'updateMemQry'){
    console.log(`updateMemQry `,msg);
    if (msg.error === true) {
      hideDiv(`mem-${msg.hash}`);
      return;
    } 
    showDiv(`mem-${msg.hash}`);
    if (msg.display === 'qry'){
      doUpdateMemQry(msg);
      return;
    }
    doUpdateFullMemory(msg); 
  }
}
function gjexHandleBorgEvent(msg){
  console.log(`gjexHandleBorgEvent():: `,msg);
}
function doOpenBorgChannelById(chanID){
  console.log(`doOpenBorgChannelById(chanID):: `,chanID);
  // Send Websock Request for channel connection.
  sendRequest({
    req: "openBorgChannelById",
    parms: {
      chanID     : chanID
    }
  });
}
function doAddNewChannelUser(msg){
  console.log(`doAddNewChannelUser(msg):: `,msg,display._userMap);
}
function doPostNewBorgChat(msg){
  console.log(`doPostNewBorgChat(msg):: `,msg);
  if (msg.chanId === borgChanId){
    pushNewChat(msg.chat);
  }
}
function doOpenBorgChannel(msg){
  const chan = msg.chan;
  borgChanId = chan.chanID;
  if (borgLounge === null) borgLounge = borgChanId;
  const title  = document.getElementById('sideChatTitle');
  if (title) title.innerHTML = chan.title;
  chatSpot = document.getElementById('wzStreamDisplay'); 
  chatSpot.style.height = 'calc(66vh)';
  chatSpot.style.overflowY = 'auto';

  if (chatStatus === 'closed'){
    showSideChat();
  }
  chanRollout(chatSpot,chan.chanState);
  return;
}
function chanRollout(div, state) {
  console.log(`chanRollout():: `, state);

  const userMap = Object.fromEntries(state.users.map(u => [u.muid, u]));
  const display = document.getElementById('wzStreamDisplay');

  // Store state for later use
  display._userMap = userMap;
  display._state = state;

  // Render all existing chats
  display.innerHTML = state.chats.map(chat => renderChatMessage(chat, userMap)).join('');
  scrollChatToBottom();
}
function doPostChannelSearch(html){
  console.log(`doPostChannelSearch(html)::`,html);
  const container = document.getElementById('channelSearchResults');
  container.innerHTML = html;
  return;
}
function scrollChatToBottom() {
    console.log(`scrollChatToBottom():: `);
    const container = document.getElementById('wzStreamDisplay');
    container.scrollTop = container.scrollHeight;
}
// Helper function to generate color from muid
function getColor(muid) {
  let hash = 0;
  for (let i = 0; i < muid.length; i++) {
    hash = muid.charCodeAt(i) + ((hash << 5) - hash);
  }
  return `hsl(${Math.abs(hash) % 360}, 70%, 55%)`;
}

// Helper function to get first letter for avatar
function getInitial(nic) {
  return nic ? nic.charAt(0).toUpperCase() : '?';
}

// Helper function to render a single chat message
function renderChatMessage(chat, userMap) {
  const user = userMap[chat.from] || {
    nic: chat.from,
    icon: '',
    muid: chat.from || 'unknown'
  };
  if (user.nic === null) {
    user.nic  = borgNic;
    user.icon = borgIcon;
  }

  console.log(`renderChatMessage():: icon`,user.icon);
  const color = getColor(user.muid || chat.from || 'unknown');
  const initial = getInitial(user.nic);
  const iconSrc = user.icon || `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40">
      <circle cx="20" cy="20" r="20" fill="${color}"/>
      <text x="20" y="28" text-anchor="middle" fill="white" font-size="18" font-family="Arial" font-weight="bold">${initial}</text>
    </svg>`
  )}`;
  return `<div class="chat-message">
    <div class="avatar-container">
      <img
        class="avatar-img"
        src='${iconSrc}'
        onerror="this.classList.add('hidden'); this.parentElement.querySelector('.avatar-fallback').classList.remove('hidden');"
        onload="this.classList.remove('hidden'); this.parentElement.querySelector('.avatar-fallback').classList.add('hidden');"

      >
      <div class="avatar-fallback ${user.icon ? 'hidden' : ''}" style="background:${color};">
        ${initial}
      </div>
    </div>
    <span class="chat-name"></span>
    <span class="chat-text"><b>${user.nic.slice(0,18)}</b> - ${chat.text}</span>
    <span class="chat-time">${new Date(chat.time).toLocaleTimeString()}</span>
  </div>`;
}

// Function to append a single new chat message
function pushNewChat(chat) {
  const display = document.getElementById('wzStreamDisplay');
  
  // Get the userMap from the display element
  const userMap = display._userMap || {};
  
  // Create the new message HTML
  const newMessageHTML = renderChatMessage(chat, userMap);
  
  // Append to existing content
  display.innerHTML += newMessageHTML;
  
  // Optional: Scroll to bottom to show new message
  display.scrollTop = display.scrollHeight;
}
/*
function chanRollout(div, state) {
  console.log(`chanRollout():: `, state);
  alert("Welcome To The Borg Space Lounge");
  
  const userMap = Object.fromEntries(state.users.map(u => [u.muid, u]));
  const display = document.getElementById('wzStreamDisplay');
  
  // Simple color generator
  function getColor(muid) {
    let hash = 0;
    for (let i = 0; i < muid.length; i++) {
      hash = muid.charCodeAt(i) + ((hash << 5) - hash);
    }
    return `hsl(${Math.abs(hash) % 360}, 70%, 55%)`;
  }
  
  // Get first letter for avatar
  function getInitial(nic) {
    return nic ? nic.charAt(0).toUpperCase() : '?';
  }
  
  display.innerHTML = `
    ${state.chats.map(chat => {
      const user = userMap[chat.from] || { 
        nic: 'Unknown', 
        icon: '',
        muid: chat.from || 'unknown'
      };
      
      const color = getColor(user.muid || chat.from || 'unknown');
      const initial = getInitial(user.nic);
      const iconSrc = user.icon || `data:image/svg+xml,${encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40">
          <circle cx="20" cy="20" r="20" fill="${color}"/>
          <text x="20" y="28" text-anchor="middle" fill="white" font-size="18" font-family="Arial" font-weight="bold">${initial}</text>
        </svg>`
      )}`;
      
      return `<div class="chat-message">
        <div class="avatar-container">
          <img 
            class="avatar-img"
            src="${iconSrc}" 
            onerror="this.classList.add('hidden'); this.parentElement.querySelector('.avatar-fallback').classList.remove('hidden');"
            onload="this.classList.remove('hidden'); this.parentElement.querySelector('.avatar-fallback').classList.add('hidden');"
          >
          <div class="avatar-fallback ${user.icon ? 'hidden' : ''}" style="background:${color};">
            ${initial}
          </div>
        </div>
        <span class="chat-name">${user.nic.slice(0,18)} :. </span>
        <span class="chat-text">${chat.text}</span>
        <span class="chat-time">${new Date(chat.time).toLocaleTimeString()}</span>
      </div>`;
    }).join('')}
  `;
}
*/
function doMainSearch(){
  const pg = document.getElementById('mainViewerPg');
  if (pg) pg.scrollTo(0,0);

  const sbox = document.getElementById('peerMemQry');
  if (sbox) sbox.focus();
}
function doUpdateMemQry(msg){
  let div = document.getElementById(`mem-${msg.hash}`);
  if (div){
    if (msg.error === true){
      div.style.display='none';
      return;
    }
    
    // Parse the HTML content (assuming msg.html contains the JSON string)
    let memoryData;
    try {
      memoryData = JSON.parse(msg.html);
    } catch(e) {
      // If it's not JSON, use the html as is
      div.innerHTML = msg.html;
      return;
    }
    
    // Build the listing HTML
    let listingHTML = `<a href="javascript:doGetFullMemory('${msg.ownMUID}','${msg.memoryID}','${msg.hash}');"><div>`;
    
    if (memoryData.renderHtml){
      div.innerHTML = memoryData.renderHtml;
      return;
    }    
    // Handle image display
    if (memoryData.ftype && memoryData.ftype.startsWith('image/')) {
      listingHTML += `
        <div style="float: left; max-height: 7em; margin-right: 1.5em;">
          <img src="http://localhost/netREQ/file=${memoryData.memoryID}" 
               alt="${memoryData.title || 'Memory image'}" 
               style="max-height: 7em; object-fit: contain;">
        </div>
      `;
    }
    
    // Add the text content
    console.log(`doUpdateMemQry():: memoryData `,memoryData);
    if (!memoryData.title) memoryData.title = `${memoryData.memType} ${memoryData.fileName} version - ${memoryData.version}`;
    if (!memoryData.description) memoryData.description = memoryData.diff.diff.slice(0,500);
    listingHTML += `
      <div style="margin-left: ${memoryData.ftype && memoryData.ftype.startsWith('image/') ? '7em' : '0'};">
        <div style="font-weight: bold; font-size: 1.1em;">
          ${memoryData.title} 
        </div>
        ${memoryData.description ? `<div style="color: #ddd; margin: 0.3em 0;">${memoryData.description}</div>` : ''}
        <div style="font-size: 0.85em; color: #999;">
          ${memoryData.tags ? `Tags: ${memoryData.tags.join(', ')}` : ''}
          ${memoryData.date ? ` • ${memoryData.date}` : ''}
        </div>
      </div>
      <div style="clear: both;"></div>
    </div></a>`;
    
    div.innerHTML = listingHTML;
  }
}
function doUpdateFullMemory(msg){
  console.log(`doUpdateFullMemory():: `,msg);
  const pg = document.getElementById('mainViewerPg');
  if (pg) pg.scrollTop = 0;  
  let div = document.getElementById(`servSidePanel`);
  showDiv(`servSidePanel`);
  let memoryData;
  try {
    memoryData = JSON.parse(msg.html);
    console.log(memoryData);
  } catch(e) {
    // If it's not JSON, use the html as is
    div.innerHTML = msg.html;
    return;
  }

  let media = '';
  let isVideo = false;
  if (memoryData.ftype && memoryData.ftype.startsWith('image/')) {
      media = `
        <div style="display: flex; align-items: center; justify-content: center;">
        <img src="http://localhost/netREQ/file=${memoryData.memoryID}"
               alt="${memoryData.title || 'Memory image'}"
               style="width:calc(100% - .5em);margin:1em 0em 1.5em 0em;">
        </div>
      `;
  }

  if (memoryData.ftype && memoryData.ftype.startsWith('video/')) {
     isVideo = true;
     media = `
        <div style="display: flex; align-items: center; justify-content: center;margin:1em 0em 1.5em 0em;">
        <video id='videoFSpot' style='text-align: center;width:100%;height:45em;' controls>
        <source src="http://localhost/netREQ/file=${memoryData.memoryID}" type="video/mp4"
          alt="${memoryData.title || 'Memory video'}"
          style="width:calc(100% - .5em);margin:1em 0em 1.5em 0em;">
        </video>
        </div>
      `;
  }

  let action = '';
  if (borgMUID === msg.ownMUID){
    action = `
      <div id="fmemActionSpot" align="right" style="padding: 0.5em;">
      <input type="button" value=" History " id="backBut" onclick="showFileHistory()">
      <!--input type="button" value=" Delete Memory " id="deleteMemoryBut"
      onclick="deleteMemoryFile('${msg.ownMUID}','${msg.hash}');"-->
     </div>`;
  }
  if (!memoryData.title) memoryData.title = `${memoryData.memType} ${memoryData.fileName} version - ${memoryData.version}`;
  if (!memoryData.description) memoryData.description = memoryData.diff.diff.slice(0,500);
  const htm = `<div class="infoCardClear" style="width:100%";>
        ${action}
        <div style="font-weight: bold; font-size: 1.8em;">
          ${memoryData.title || 'Untitled'}
        </div>
        ${media}
        ${memoryData.description ? `<div style="color: #ddd; margin: 0.3em 0;">${memoryData.description}</div>` : ''}
        <div style="font-size: 0.85em; color: #999;">
          ${memoryData.tags ? `Tags: ${memoryData.tags.join(', ')}` : ''}
          ${memoryData.date ? ` • ${memoryData.date}` : ''}
        </div>
        </div> 
  `;
  div.innerHTML = htm;
  if (isVideo){
    videoFObj = document.getElementById('videoFSpot');   
    if (videoFObj){
      if (!videoFObj._hasMetaListener) {
        videoFObj.addEventListener("loadedmetadata", onFVMetaLoaded);
        videoFObj._hasMetaListener = true;
      }
    }
  }
}
function doGetFullMemory(ownID,memoryID,memoryHash){
  sendRequest({
    req: "displayBorgMemory",
    parms: {
      ownMUID    : ownID,
      memoryID   : memoryID,
      memoryHash : memoryHash,
    }
  });
}
function deleteMemoryFile(ownID,memoryID){
  let conf = confirm('Delete This Memory Now?');
  if (!conf) return;

  sendRequest({
    req: "deleteBorgMemory",
    parms: {
      ownMUID    : ownID,
      memoryID   : memoryID,
    }
  });
}
function doDisResultCreateBorgChannel(j){
  console.log(`doDisResultCreateBorgChannel():: `,j);
  alert(j.html);
}
function doDisResultCreateBorgMemory(j){
  console.log(`doDisResultCreateBorgMemory():: `,j);
  alert(j.html);
}
function doDeleteBorgMemory(j){
  alert('memory deleted');
  hideDiv('servSidePanel');
}
function onFVMetaLoaded() {
  const video = videoFObj;

  console.log("metadata loaded");
  const w = video.videoWidth;
  const h = video.videoHeight;

  video.loop = true;

  if (h > w) {
    console.log("Portrait");
    video.classList.add("portraitVideo");
    video.classList.remove("landscapeVideo");
  } else {
    console.log("Landscape");
    video.classList.add("landscapeVideo");
    video.classList.remove("portraitVideo");
  }
}
function doUpdateMemQryOld(msg){
  let div = document.getElementById(`mem-${msg.hash}`);
  console.log(`doUpdateMemQry():: div`,div);
  if (div){
    if (msg.error === true){
      div.style.display='none';
      return;
    }
    div.innerHTML = msg.html;
  }
}
function doUpdateUpload(msg){

  let div = document.getElementById('uploadSpot');
  if (div){
    div.innerHTML = msg.text;
  }
}

/*
********************
Override Date class so that all nodes use one unifide time dictated By the root node.
Capture the real Date constructor and real Date.now
********************
*/

const RealDate = Date;
const realNow = RealDate.now;

let peerTCorrection = 0;

// Override the Date constructor
function CorrectedDate(...args) {
  if (args.length === 0) {
    return new RealDate(realNow() + peerTCorrection);
  }
  return new RealDate(...args);
}

// Copy static methods
CorrectedDate.now = () => realNow() + peerTCorrection;
CorrectedDate.UTC = RealDate.UTC;
CorrectedDate.parse = RealDate.parse;

// Preserve prototype so instanceof still works
CorrectedDate.prototype = RealDate.prototype;

// Install the override
Date = CorrectedDate;//console.error('running::',process.title);

function parseChronyOffset(output) {
  // Find the line containing "Last offset"
  const match = output.match(/Last offset\s*:\s*([+-]?\d+\.?\d*)\s*seconds/i);
  if (!match) {
    throw new Error("Could not parse chronyc tracking output");
  }

  const seconds = parseFloat(match[1]);
  const milliseconds = Math.round(seconds * 1000);

  return milliseconds;
}


/*
 ::End Time Overide code
*/

/************************************************************
 *  CORE FUNCTIONS
 ************************************************************/

function init() {
  console.log("helloworld");
  setInterval(updateBorgClock, 500); // smooth 10Hz update
  updateBorgClock();
  setInterval(getBorgTime, 60*1000); 
  getBorgTime();
  getAccountInfo();
  getBorgChannel();
}
document.addEventListener('keydown', function(event) {
  if (event.key === 'Enter' && !event.shiftKey) {  
    event.preventDefault();
    sendChatMsg();
  }
});
function sendChatMsg(){
  cbox = document.getElementById('sideChatInput');
  if (!cbox || document.activeElement !== cbox){
    return;
  }
  let msg = cbox.value; 
  resetTextarea(cbox);
  return;
}
function pushChatMsg(msg){
}
function resetTextarea(textarea) {
  const text = textarea.value;
  textarea.value = '';
  textarea.setSelectionRange(0, 0);  // Reset cursor
  textarea.scrollTop = 0;            // Reset scroll position
  textarea.focus();
  const msg = {
    req : "sendChanChat",
    msg : {
      chanID : borgChanId,
      txt    : text
    }
  }
  console.log(`sideChat.resetTextarea():: `,msg);
  pushNewChat({
    from: borgMUID,
    text: text,
    time: Date.now()
  });
  sendRequest(msg);
}
function getBorgTime(){
  console.log(`getBorgTime():: TTTT:TTT:TTTT: `);
  sendRequest({req: "sendBorgTime"});
}
function doUpateBorgTime(j){
  console.log(`doUpateBorgTime():: j`,j);
  peerTCorrection = j.borgTime;
  console.log(`doUpateBorgTime():: `, doUpateBorgTime);
}
function updateBorgClock() {
  const now = new Date(); // this uses your overridden Date.now()
  const clock = document.getElementById('borgClock');
  if (clock) clock.textContent = `Borg Unified Time: ${new Date().toLocaleString()}`;
}

function chkYouTubeImage(img) {
  console.log(img.attributes);
}
function getBorgChannel() {
  sendRequest({ req: "getBorgChannel" });
}
function getAccountInfo() {
  sendRequest({ req: "sendAccountInfo" });
}

function getSendShellsToMbr(muid,nic,icon) {
  icon =  encodeURIComponent(encodeURIComponent(icon));
  sendRequest({
    req: "getSendShellsToMbr",
    parms: { mode: MODE, muid,nic,icon }
  });
}

function doCloseWalletOpt() {
  showDiv("transactionSpot");
  hideDiv("serviceMenu");
}

function cancelSendShells() {
  showDiv("transactionSpot");
}

function doSendShellsNow() {
  var bmgp = document.getElementById("sendBMGPAmt").value;
  var mnic = document.getElementById("sendToNic").value;
  var muid = document.getElementById("sendToMUID").value;

  if (confirm("Send " + bmgp + " BORG Shells To " + mnic + " Now?")) {
    sendRequest({
      req: "doSendShells",
      parms: {
        mode: MODE,
        address: null,
        amt: bmgp,
        mbrMUID: muid
      }
    });
  }
}

function doSendRegServiceFrm() {
  sendRequest({
    req: "getRegServiceFrm",
    parms: { mode: MODE }
  });
}

function doSendRegServiceReq() {
  var but   = document.getElementById("psrvRegBut");
  but.disabled = true;

  var host  = document.getElementById("psrvHost").value.trim();
  var port  = document.getElementById("psrvPort").value.trim();
  var point = document.getElementById("psrvEndPoint").value.trim();
  var title = document.getElementById("psrvTitle").value.trim();
  var desc  = document.getElementById("psrvDesc").value.trim();

  var cport = port ? ":" + port : "";
  if (point[0] !== "/") point = "/" + point;

  if (confirm("Register Service https://" + host + cport + point + " Now?")) {
    sendRequest({
      req: "doRegNewService",
      parms: {
        mode: MODE,
        host,
        port,
        endPoint: point,
        title,
        desc
      }
    });
  } else {
    but.disabled = false;
  }
}

function doSendTrendingReq() {
  sendRequest({
    req: "sendTrendingList",
    parms: { mode: MODE }
  });
}

function doSendUseDefaultWallet() {
  hideDiv("walletForm");
  sendRequest({
    req: "useNewWallet",
    wallet: { ownMUID: "useDefault" },
    parms: { mode: MODE }
  });
}

function doSendUseWallet(w) {
  sendRequest({
    req: "useNewWallet",
    wallet: w,
    parms: { mode: MODE }
  });
}

function doSendServiceListReq() {
  sendRequest({
    req: "sendServiceList",
    parms: { mode: MODE }
  });
}

function borgSendUpdateResByUrl(url, res, callbck = null, extendTime = 50) {
  sendRequest(
    {
      req: "borgUpdateResByUrl",
      parms: { mode: MODE, url, res },
      callbck
    },
    extendTime
  );
}

function doSendUpdateResByUrl(url, res, callbck = null, extendTime = 50) {
  sendRequest(
    {
      req: "updateResByUrl",
      parms: { mode: MODE, url, res },
      callbck
    },
    extendTime
  );
}

function doSendBorgFileSys() {
  showDiv("serviceMenu");
  hideDiv(`servSidePanel`);
  sendRequest({
    req: "sendBorgFileSys",
    parms: { mode: MODE }
  });
}

function doSendStoresReq() {
  sendRequest({
    req: "sendStoresList",
    parms: { mode: MODE }
  });
}

function doSendWalletOptions() {
  hideDiv("transactionSpot");
  showDiv("serviceMenu");
  sendRequest({
    req: "sendWalletOptions",
    parms: { mode: MODE }
  });
}
function createBorgChannel() {
    // 1. Create the Modal Overlay
    const overlay = document.createElement('div');
    overlay.id = 'borg-modal-overlay';
    overlay.style.cssText = `
        position: fixed; top: 0; left: 0; width: 100%; height: 100%;
        background: rgba(0, 0, 0, 0.8); backdrop-filter: blur(4px);
        display: flex; justify-content: center; align-items: center;
        z-index: 9999; font-family: sans-serif;
    `;
    let title = "Create New BorgChat Channel";
    // 2. Build the Modal Form HTML
    overlay.innerHTML = `
        <div style="background: #1e2e1e; border: 2px solid #4caf50; border-radius: 8px; padding: 25px; width: 550px; color: #e0e0e0; box-shadow: 0 0 20px rgba(76, 175, 80, 0.3);">
            <h3 style="color: #4caf50; margin-top: 0; text-shadow: 0 0 5px rgba(76,175,80,0.5);">${title}</h3>

            <form id="borg-newChan-form" enctype="multipart/form-data">
                <!-- Visible Inputs -->
                <div style="margin-bottom: 15px;">
                    <label style="display:block; margin-bottom: 5px; font-size: 0.9em;">Choose Your Borg Name</label>
                    <input type="text" name="chanTitle" required style="width: 100%; padding: 8px; background: #0d1a0d; border: 1px solid #4caf50; color: #fff; border-radius: 4px;">
                </div>

                <div style="margin-bottom: 15px;">
                    <label style="display:block; margin-bottom: 5px; font-size: 0.9em;">Description</label>
                    <textarea name="description" rows="3" style="width: 100%; padding: 8px; background: #0d1a0d; border: 1px solid #4caf50; color: #fff; border-radius: 4px; resize: vertical;"></textarea>
                </div>

                <div ID='uploadSpot'></div>
                <div style="display: flex; justify-content: flex-end; gap: 10px;">
                    <button type="button" onclick="document.getElementById('borg-modal-overlay').remove()" style="padding: 8px 15px; background: #333; color: #aaa; border: 1px solid #555; border-radius: 4px; cursor: pointer;">Cancel</button>
                    <button type="submit" style="padding: 8px 15px; background: #4caf50; color: white; border: none; border-radius: 4px; font-weight: bold; cursor: pointer; text-shadow: 0 0 5px rgba(76,175,80,0.5);">Assimilate Now</button>
                </div>
            </form>
        </div>
    `;

    document.body.appendChild(overlay);

    // 3. Attach the submit event listener to call doCreateBorgChannel

    const form = document.getElementById('borg-newChan-form');
    form.addEventListener('submit', async function(e) {

        e.preventDefault(); // Prevent default form submission
        // Collect form data
        const formData = new FormData(this);

        // Call the backend logic
        await doCreateBorgChannel(formData);
    });
}
async function doCreateBorgChannel(formData) {
    // 1. Extract ONLY the text fields from the FormData object
    const userMetadata = {
      title : formData.get('chanTitle'),
      desc  : formData.get('description'),
    };
    console.log(`FormData`,formData);
    console.log("Extracted Metadata for P2P broadcast:", userMetadata);

    var ranTime = new Date().getMilliseconds();

    sendRequest({
      req    : "createBorgChannel",
      data   : userMetadata,
      xr     : "&xr=" + ranTime
    });

    // Close the modal on success
    document.getElementById('borg-modal-overlay').remove();
    alert("New Channel Assimilation In Progress... Propagating to Borg Collective");
}
function openChannelById(chanID){
    let conf = confirm('Change Channel Now?');
    if (!conf) return;
    hideDiv('borgChannelSearch');
    sendRequest({
      req    : "openChannelById",
      chanID : chanID,
    });
}
function openRegisterBorgFarm() {
    if (availShells < 1000) {
      alert('Not Enough Shells To Register A Farm');
      return;
    }

    // 1. Create the Modal Overlay
    const overlay = document.createElement('div');
    overlay.id = 'borg-modal-overlay';
    overlay.style.cssText = `
        position: fixed; top: 0; left: 0; width: 100%; height: 100%;
        background: rgba(0, 0, 0, 0.8); backdrop-filter: blur(4px);
        display: flex; justify-content: center; align-items: center;
        z-index: 9999; font-family: sans-serif;
    `;
    let title = ".: Prepare Unit For Assimilation :.";

    // 2. Build the Modal Form HTML
    overlay.innerHTML = `
        <div style="background: #1e2e1e; border: 2px solid #4caf50; border-radius: 8px; padding: 25px; width: 550px; color: #e0e0e0; box-shadow: 0 0 20px rgba(76, 175, 80, 0.3);">
            <h3 style="color: #4caf50; margin-top: 0; text-shadow: 0 0 5px rgba(76,175,80,0.5);">${title}</h3>

            <form id="borg-upload-form" enctype="multipart/form-data">
                <!-- Visible Inputs -->
                <div style="margin-bottom: 15px;">
                    <label style="display:block; margin-bottom: 5px; font-size: 0.9em;">Farm Node IP</label>
                    <input type="text" name="nodeIp" required style="width: 100%; padding: 8px; background: #0d1a0d; border: 1px solid #4caf50; color: #fff; border-radius: 4px;">
                </div>

                <div style="margin-bottom: 15px;">                                                                                                                                                                                                              <label style="display:block; margin-bottom: 5px; font-size: 0.9em;">Login ID</label>                                                                                                                                           <input type="text" name="loginId" required style="width: 100%; padding: 8px; background: #0d1a0d; border: 1px solid #4caf50; color: #fff; border-radius: 4px;">                                                                         </div>
                <div style="margin-bottom: 15px;">                                                                                                                                                                                                              <label style="display:block; margin-bottom: 5px; font-size: 0.9em;">Password</label>                                                                                                                                           <input type="password" name="password" required style="width: 100%; padding: 8px; background: #0d1a0d; border: 1px solid #4caf50; color: #fff; border-radius: 4px;">                                                                         </div>
                <div ID='uploadSpot'></div>
                <div style="display: flex; justify-content: flex-end; gap: 10px;">
                    <button type="button" onclick="document.getElementById('borg-modal-overlay').remove()" style="padding: 8px 15px; background: #333; color: #aaa; border: 1px solid #555; border-radius: 4px; cursor: pointer;">Cancel</button>
                    <button type="submit" style="padding: 8px 15px; background: #4caf50; color: white; border: none; border-radius: 4px; font-weight: bold; cursor: pointer; text-shadow: 0 0 5px rgba(76,175,80,0.5);">Assimilate Now</button>
                </div>
            </form>
        </div>
    `;

    document.body.appendChild(overlay);

    // 3. Attach the submit event listener to call doCreateBorgMemory

    const form = document.getElementById('borg-upload-form');
    form.addEventListener('submit', async function(e) {

        e.preventDefault(); // Prevent default form submission
        // Collect form data
        const formData = new FormData(this);

        // Call the backend logic
        await doRegisterBorgFarm(formData);
    });
}
function doRegisterBorgFarm(formData){
  const farm = {
    IP    : formData.get('nodeIp'),
    user  : formData.get('loginId'),
    passw : formData.get('password')
  };

  const msg = {
    req  : 'registerBorgFarm',
    farm : farm
  };
  sendRequest(msg);
  console.log(`doRegisterBorgFarm(formData) msg`,msg);
}
function doShowResultFarmReg(j){
  spot = document.getElementById('borg-modal-overlay');
  if (spot) spot.remove();

  console.log(`doShowResultFarmReg(j):: `,j);
  alert(`Register Farm Result: ${j.msg}`);
}
function openBorgUserEdit(firstTime=true) {
    // 1. Create the Modal Overlay
    const overlay = document.createElement('div');
    overlay.id = 'borg-modal-overlay';
    overlay.style.cssText = `
        position: fixed; top: 0; left: 0; width: 100%; height: 100%;
        background: rgba(0, 0, 0, 0.8); backdrop-filter: blur(4px);
        display: flex; justify-content: center; align-items: center;
        z-index: 9999; font-family: sans-serif;
    `;
    let title = "Edit Borg User Profile";
    if (firstTime) {
      title = ".: Welcome To The Borg Collective :. ";
    }
    // 2. Build the Modal Form HTML
    overlay.innerHTML = `
        <div style="background: #1e2e1e; border: 2px solid #4caf50; border-radius: 8px; padding: 25px; width: 550px; color: #e0e0e0; box-shadow: 0 0 20px rgba(76, 175, 80, 0.3);">
            <h3 style="color: #4caf50; margin-top: 0; text-shadow: 0 0 5px rgba(76,175,80,0.5);">${title}</h3>

            <form id="borg-upload-form" enctype="multipart/form-data">
                <!-- Visible Inputs -->
                <div style="margin-bottom: 15px;">
                    <label style="display:block; margin-bottom: 5px; font-size: 0.9em;">Choose Your Borg Name</label>
                    <input type="text" name="nicname" required style="width: 100%; padding: 8px; background: #0d1a0d; border: 1px solid #4caf50; color: #fff; border-radius: 4px;">
                </div>

                <!--div style="margin-bottom: 15px;">
                    <label style="display:block; margin-bottom: 5px; font-size: 0.9em;">Description</label>
                    <textarea name="description" rows="3" style="width: 100%; padding: 8px; background: #0d1a0d; border: 1px solid #4caf50; color: #fff; border-radius: 4px; resize: vertical;"></textarea>
                </div-->

                <div style="margin-bottom: 20px; border: 1px dashed #555; padding: 10px; text-align: center; border-radius: 4px;">
                    <label style="display:block; margin-bottom: 5px; font-size: 0.9em; cursor: pointer;">
                        Change User Avitar
                        <input type="file" name="fileData" required style="display: block; margin: 10px auto 0; color: #ccc;">
                    </label>
                </div>
                <div ID='uploadSpot'></div>
                <div style="display: flex; justify-content: flex-end; gap: 10px;">
                    <button type="button" onclick="document.getElementById('borg-modal-overlay').remove()" style="padding: 8px 15px; background: #333; color: #aaa; border: 1px solid #555; border-radius: 4px; cursor: pointer;">Cancel</button>
                    <button type="submit" style="padding: 8px 15px; background: #4caf50; color: white; border: none; border-radius: 4px; font-weight: bold; cursor: pointer; text-shadow: 0 0 5px rgba(76,175,80,0.5);">Assimilate Now</button>
                </div>
            </form>
        </div>
    `;

    document.body.appendChild(overlay);

    // 3. Attach the submit event listener to call doCreateBorgMemory

    const form = document.getElementById('borg-upload-form');
    form.addEventListener('submit', async function(e) {

        e.preventDefault(); // Prevent default form submission
        // Collect form data
        const formData = new FormData(this);

        // Call the backend logic
        await doUpdateBorgProfile(formData);
    });
}
async function doUpdateBorgProfile(formData) {
  //  try {
        // 1. Extract ONLY the text fields from the FormData object
        const userMetadata = {
          file    : formData.get('fileData'),
          nicname : formData.get('nicname'),
        };
        console.log(`FormData`,formData);
        console.log("Extracted Metadata for P2P broadcast:", userMetadata);
        
        const nIcon = await startIconPhotoUpload(userMetadata.file);
        console.log(`doUpdateBorgProfile():: nIcon`,nIcon);
  
        let chkSum = nIcon.filePath.replace('uploads\\','');
        
        const icon = {
          fname : nIcon.fileName,
          fcsum : chkSum.replace('.tmp',''),
          rname : nIcon.repoInfo.rname,
          folder: nIcon.repoInfo.folderID,
          path  : nIcon.repoInfo.path,
          ftype : nIcon.mimeType
        }

        var ranTime = new Date().getMilliseconds();

        sendRequest({
          req    : "updateBorgProfile",
          nicname: userMetadata.nicname,
          fuid   : nIcon.fuid,
          icon   : icon,
          xr     : "&xr=" + ranTime
        });

        // Close the modal on success
        document.getElementById('borg-modal-overlay').remove();
        alert("New Human Assimilation In Progress... Propagating to Borg Collective");

/*    } catch (err) {
        console.error('Error Assimilating new Human:', err);
        alert('Failed to Assimilate New Human.');
    }
*/
}
function startIconPhotoUpload(file){
  //scrollToTop();

  const meta = 'ownerMUID=localMUID' +
    '&path=' + encodeURIComponent('/') +
    '&folderID=0' + 
    '&rname=MyFiles' + 
    '&encrypt=0';
  const url  = 'storeRepoFileOnTree.php?' + meta;
  console.log(`startIconPhotoUpload():: url`,url);

  var spot   = document.getElementById('uploadSpot');
  var html   = "<div style='padding:.5em;display:inline;height:28px;color:#777777;'>";
  html += "<div class='mkyloader'></div>Uploading File For Storage On The PeerTree...</div>";
  spot.innerHTML = html;

  let xhr      = getHttpConnection();
  let formData = new FormData();
  let photo    = file;
  console.log(photo);
  formData.append("photo", photo);

  return new Promise((resolve) => {
    xhr.upload.addEventListener('progress', function(e){
      var file1Size = photo.size;
      if (e.loaded <= file1Size){
        var percent = Math.round(e.loaded / file1Size * 100);
        spot.innerHTML = 'Uploading... ' + percent + '%';
      }
      if (e.loaded == e.total){
        spot.innerHTML = html;
      }
    });

    xhr.timeout = 24 * 60 * 60;
    xhr.open("POST", url);
    xhr.onreadystatechange = function(){
      if (xhr.readyState == 4){
        console.log(xhr.status);
        if (xhr.status == 200){
          var j = xhr.responseText;
          console.log(j);
          try {
            j = JSON.parse(j);
            if (j.result){
              resolve(j);
              return;
            }
            resolve(null)
            spot.innerHTML = "<h2>" + j.msg + "</h2>";
          } catch(err){
            spot.innerHTML = "<h2>JSON Error In Upload Response</h2>is::" + err + xhr.responseText;
          }
        }
      }
    };
    xhr.send(formData);
  });
}
/************************************************************
 *  SEARCH / QUERY
 ************************************************************/

function loadHashQry(n, qry) {
  doSendPeerMemQry(qry);
  window.scrollTo({ top: 0, left: 0, behavior: "smooth" });
  hideDiv("transactionSpot");
}

function doSendPeerMemQry(hashStr = null) {
  hideDiv("transactionSpot");
  showDiv("serviceMenu");

  var cqry = document.getElementById("peerMemQry");
  var qry = hashStr || cqry.value || "";

  cqry.value = qry;

  showSearching();

  var ranTime = new Date().getMilliseconds();

  sendRequest({
    req: "sendPeerQryResults",
    parms: {
      mode: MODE,
      qry,
      xr: "&xr=" + ranTime
    }
  });
}
function doSearch() {
  var cqry   = document.getElementById("sQry");
  var prompt = cqry.value || "";

  cqry.value = '';

  if (chatStatus === 'closed'){
    showSideChat();
  }

  showDiv(`borgChatLoading`);

  var ranTime = new Date().getMilliseconds();

  sendRequest({
    req: "sendBorgChatMsg",
    parms: {
      mode   : MODE,
      prompt : prompt,
      xr     : "&xr=" + ranTime
    }
  });
}

function showSearching() {
  var spot = document.getElementById("Searching");
  if (spot) spot.style.display = "block";
}

function hideSearching() {
  var spot = document.getElementById("Searching");
  if (spot) spot.style.display = "none";
}

/************************************************************
 *  ACCOUNT CREATION / LOGIN
 ************************************************************/

function doLinkAccount() {
  if (!confirm("Link This Wallet To Your BitMonky Account?")) return;

  butToFetching("butLinkAcc");

  sendRequest({
    req: "linkAccount",
    parms: {
      loginID: document.getElementById("loginID").value,
      password: document.getElementById("password").value
    }
  });
}

function doCreateAccount(nicname,icon,age=0,sex=0) {
  if (!confirm("Create A BitMonky Account For This Wallet?")) return;

  butToFetching("butCreateAcc");

  var sex = document.getElementById("isMale").checked ? 1 : 0;

  sendRequest({
    req   : "createAccount",
    parms : {
      firstname : nicname,
      icon      : icon,
      age       : age,
      sex       : sex
    }
  });
}

function doServiceLogin(service) {
  var useSrv;
  try {
    useSrv = JSON.parse(service);
  } catch (e) {
    console.log("JSON error", e);
    return;
  }

  sendRequest({
    req: "sendLoginToken",
    parms: { busProfile: useSrv.busProfileID },
    service: useSrv
  });
}

function doLogin() {
  if (!hasAccount) {
    alert("No Account Found... Please create an account or use the Link Account option");
    return;
  }

  butToFetching("loginBut");
  sendRequest({ req: "sendLoginToken" });
}

/************************************************************
 *  RESPONSE HANDLER
 ************************************************************/

function handleResponse(j) {
  console.log(j);

  butRestoreTo("butCreateAcc", " Create BitMonky Account ");

  if (j.req === "repPINFail") {
    alert("Incorrect PIN Provided... Access Refused");
    return;
  }
  if (j.action === "sendBorgMail") {
    doSendBorgMailSys();
    return;
  }
  if (j.action === "deleteBorgMail") {
    doSendBorgMailSys();
    return;
  }
  if (j.action === 'registerBorgFarm'){
    doShowResultFarmReg(j);
    return;
  }
  if (j.action === "linkAccount") {
    doSaveLinkAccountInfo(j);
    getAccountInfo();
  }
  if (j.action === "createBorgChannel"){
    //doDisResultCreateChannel(j);
    //console.log(`doOpenBorgChannelById():: j`,j);
  }
  if (j.action === "createBorgMemory"){
    doDisResultCreateBorgMemory(j);
  }
  if (j.action === "deleteBorgMemory"){
    doDeleteBorgMemory(j);
  }
  
  if (j.action === "createAccount") {
    doSaveNewAccountInfo(j);
    getAccountInfo();
  }

  if (j.action === "sendAccountInfo") {
    hasAccount = j.hasAccount;
    doShowAccountInfo(j);
  }
  if (j.action === qryAction) doPutQryResults(j);
  if (j.action === "getSendShellsToMbr") doPutQryResults(j);
  if (j.action === "doSendShells") doShowSendShellsResult(j);
  if (j.action === "sendTrendingList") doShowTrendingList(j);
  if (j.action === "sendServiceList") doShowStoresList(j);
  if (j.action === "getRegServiceFrm") doShowStoresList(j);
  if (j.action === "doRegNewService") doHandleNewReg(j);
  if (j.action === "sendStoresList") doShowStoresList(j);
  if (j.action === "sendBorgFileSys") doShowBorgFileSys(j);
  if (j.action === "sendBorgMailSys") doShowBorgMailSys(j);
  if (j.action === "sendBorgGjexSys") doShowBorgGjexSys(j);
  if (j.action === 'gjexPlaceBuy')    gjexHandlerPlaceBuy(j);
  if (j.action === 'gjexPlaceSell')   gjexHandlerPlaceSell(j);
  if (j.action === 'gjexCancelOrder') gjexHandlerCancel(j);
  if (j.action === 'gjexQryBook')     gjexHandlerBook(j);
  if (j.action === 'gjexQryTrades')   gjexHandlerTrades(j);
  if (j.action === 'gjexQryMyOrders') gjexHandlerMyOrders(j);
  if (j.action === 'gjexQryBalances') gjexHandlerBalances(j);
  if (j.action === "getFileLineage") doShowFileLineage(j);

  if (j.action === "qryMailUsers") {
    if (typeof handlerUserSearch === 'function') handlerUserSearch(j);
    return;
  }
  if (j.action === "sendBorgTime") doUpateBorgTime(j);
  if (j.action === "updateAccount") getAccountInfo();
 
  if (j.action === "updateResByUrl" || j.action === "borgUpdateResByUrl") {
    doUpdateResByUrl(j);
  }

  if (j.action === "sendBorgChatMsg") {
    //hideSearching();
    doShowBorgResponse(j);
  }

  if (j.action === "sendPeerQryResults") {
    hideSearching();
    doShowQryResults(j);
  }

  if (j.action === "sendWalletOptions") {
    hideDiv("walletForm");
    doShowQryResults(j);
    createAutoSelect({
      title: "Send BORG Shells To",
      promt: "Type Name",
      action: "qryMemberSendTo"
    });
  }
  if (j.action === "searchChannels") {
    showDiv("borgChannelSearch");
    //doShowQryResults(j);
    createAutoSelect({
      title: "Search Channels",
      promt: "Type Topic",
      action: "searchChannelsAutoQry"
    },'autoSearchChanSpot','channelSearchResults');
  }

  if (j.req === "useNewWallet") {
    if (j.result) {
      alert("Wallet Changed");
      getAccountInfo();
    } else {
      alert("Wallet Change Failed... Try Again");
    }
    return;
  }

  if (j.action === "sendLoginToken") {
    var url = "https://web." + ROOT_DOMAIN + "/whzon/mbr/mbrLogin.php?pToken=" + j.accToken + "&pMUID=" + j.pMUID;
    if (j.login) url = j.login;

    if (confirm("Login to Web Service Now?")) {
      var appw = window.open(url, "bitMonky");
      if (!appw) {
        alert("Please disable your popup blocker!");
        var link = document.createElement("a");
        link.target = "BorgIOS.net";
        link.href = url;
        link.click();
      }
    }

    butRestoreTo("loginBut", " BorgOIS.net Online ");
  }
}

/************************************************************
 *  UI HELPERS
 ************************************************************/
function butRestoreTo(id, name) {
  var but = document.getElementById(id);
  if (but) {
    but.value = name;
    but.disabled = false;
  }
}

function butToFetching(id) {
  var but = document.getElementById(id);
  if (but) {
    but.value = " Fetching ... ";
    but.disabled = true;
  }
}

function hideDiv(id) {
  var spot = document.getElementById(id);
  if (spot) spot.style.display = "none";
}

function showDiv(id, display = "block") {
  var spot = document.getElementById(id);
  if (spot) spot.style.display = display;
}

function format(value) {
  return "<span class='mkyMoney'>" + value + "</span>";
}

/************************************************************
 *  FILE SYS / STORE / TRENDING / QUERY RESULTS
 ************************************************************/
/*
function doShowFileLineage(j){
  hideSearching();
  const spot = document.getElementById('servSidePanel');
  if (!spot) return;

  const versions = (j.versions || []).slice().sort((a,b)=>b.fverVersion - a.fverVersion);

  let html = `<div style='padding:1em;'>`;
  html += `<h2>Version History</h2>`;
  html += `<div style='color:#999;font-size:.9em;margin-bottom:.5em;'>`;
  html += j.lineageID ? `Lineage: <code>${j.lineageID}</code>` : `Lineage: (none — this file is not versioned)`;
  html += `</div>`;

  if (versions.length === 0){
    html += `<div style='color:#999;'>No history recorded for this file.</div>`;
  } else {
    html += `<table style='width:100%;color:#ddd;border-collapse:collapse;'>`;
    html += `<tr>
      <th align='left' style='padding:.25em .5em;'>Ver</th>
      <th align='left' style='padding:.25em .5em;'>Date</th>
      <th align='left' style='padding:.25em .5em;'>Size</th>
      <th align='left' style='padding:.25em .5em;'>Checksum</th>
      <th align='left' style='padding:.25em .5em;'></th>
    </tr>`;
    for (const v of versions){
      const date = v.fverDate ? new Date(v.fverDate).toLocaleString() : '—';
      const cs   = (v.fverCheckSum || '').slice(0, 12);
      const memID = v.fverDiffMemID || '';
      html += `<tr style='border-top:1px solid #333;'>
        <td style='padding:.25em .5em;'>v${v.fverVersion}</td>
        <td style='padding:.25em .5em;'>${date}</td>
        <td style='padding:.25em .5em;'>${v.fverFileSize ?? ''}</td>
        <td style='padding:.25em .5em;'><code>${cs}</code></td>
        <td style='padding:.25em .5em;text-align:right;'>
          ${memID ? `<input type='button' value=' Show Diff ' onclick='showDiffMem("${memID}")'/>` : ''}
          <input type='button' value=' Restore ' onclick='restoreFileVersion("${v.fverFUID}", ${v.fverVersion})'/>
        </td>
      </tr>`;
    }
    html += `</table>`;
  }

  html += `<div align='right' style='margin-top:1em;'>`;
  html += `<input type='button' value=' Close ' onclick='hideDiv("servSidePanel");'/>`;
  html += `</div></div>`;

  spot.innerHTML = html;
  showDiv('servSidePanel');
}
*/
function doShowSendShellsResult(j) {
  if (j.actionRes) {
    getAccountInfo();
    alert("Transaction Complete");
  } else {
    alert("Could Not Send... Response Was: " + j.actionRes.msg);
  }
}

function doShowLinkAccount(j) {
  hideDiv("newAccountSpot");

  var spot = document.getElementById("linkAccountSpot");
  if (!spot) return;

  var htm = "<div align='right'>";
  htm += "<input ID='butCreateAcc' type='button' value=' Create BitMonky Account ' onclick='doShowCreateAccount();'/> ";
  htm += "<input ID='butLinkAcc' type='button' value=' Link Account ' onclick='doLinkAccount();'/>";
  htm += "</div>";
  htm += "<input ID='loginID' type='text' placeholder='Account Login ID'/>";
  htm += "<br/><input ID='password' type='password' placeholder='Password'/>";

  spot.innerHTML = htm;
  spot.style.display = "block";
}

function doShowCreateAccount() {
  hideDiv("linkAccountSpot");
  showDiv("newAccountSpot");
}

function doShowAccountOptions(j) {
  var spot = document.getElementById("accountInfo");
  if (!spot) return;

  var htm = "<div class='infoCardClear'>";
  htm += "Account Owner: " + format("No BitMonky Account Found");
  htm += "<br/>" + getAddressSpot(j);
  htm += "<br/>Balance: " + format("NA");
  htm += "<br clear='right'>";
  htm += "<div ID='linkAccountSpot' class='infoCardClear' style='background:#151515;display:none;'></div>";
  htm += "<div ID='newAccountSpot' class='infoCardClear' style='background:#151515;'>";
  htm += "<div align='right'>";
  htm += "<input ID='butCreateAcc' type='button' value=' Create BitMonky Account ' onclick='doCreateAccount();'/> ";
  htm += "<input ID='butLinkAcc' type='button' value=' Link Account ' onclick='doShowLinkAccount();'/>";
  htm += "</div>";
  htm += "<input ID='nicname' type='text' placeholder='Choose Nicname'/>";
  htm += "<br/><input ID='age' type='text' placeholder='Age'/>";
  htm += "<br/><input ID='isMale' type='radio' name='fsex' value='0' checked/>Male ";
  htm += "<input ID='isFemale' type='radio' name='fsex' value='1' />Female";
  htm += "</div></div>";

  spot.innerHTML = htm;

  if (j.result === false && j.data) alert(j.error);
}

function doShowTrendingList(j) {
  var spot = document.getElementById("serviceMenu");
  if (spot) {
    spot.innerHTML = j.html;
  } else {
    spot = document.createElement("DIV");
    spot.id = "serviceMenu";
    spot.innerHTML = j.html;
    document.body.appendChild(spot);
  }
}

function doShowStoresList(j) {
  var spot = document.getElementById("serviceMenu");
  if (spot) {
    spot.innerHTML = j.html;
  } else {
    spot = document.createElement("DIV");
    spot.id = "serviceMenu";
    spot.innerHTML = j.html;
    document.body.appendChild(spot);
  }
}
function doShowBorgResponse(j) {
  if (chatStatus === 'closed'){
    showSideChat();
  }
  hideDiv(`borgChatLoading`);
  const html = j.html.replaceAll(/\r?\n/g, '<br/>');

  var spot = document.getElementById("wzStreamDisplay");
  if (spot) {
    spot.innerHTML = html;
  } else {
    spot = document.createElement("DIV");
    spot.id = "serviceMenu";
    spot.innerHTML = html;
    document.body.appendChild(spot);
  }
}
function doShowQryResults(j) {
  var spot = document.getElementById("serviceMenu");
  if (spot) {
    spot.innerHTML = j.html;
  } else {
    spot = document.createElement("DIV");
    spot.id = "serviceMenu";
    spot.innerHTML = j.html;
    document.body.appendChild(spot);
  }
}

function doHandleNewReg(j) {
  var spot = document.getElementById("serviceMenu");

  if (j.actionRes.result === false) {
    j.html = "<h2 style='color:darkKhaki;'>" + j.actionRes.msg + "</h2>";
    setTimeout(doSendRegServiceFrm, 3000);
  } else {
    doSendServiceListReq();
    return;
  }

  if (spot) {
    spot.innerHTML = j.html;
  } else {
    spot = document.createElement("DIV");
    spot.id = "serviceMenu";
    spot.innerHTML = j.html;
    document.body.appendChild(spot);
  }
}

function doShowBorgFileSys(j) {
  var spot = document.getElementById("serviceMenu");

  if (spot) {
    spot.innerHTML = j.html;

    if (j.js) {
      var old = document.getElementById(j.jsID);
      if (old) old.remove();

      var script = document.createElement("script");
      script.id = j.jsID;
      script.type = "text/javascript";
      script.textContent = j.js;
      document.head.appendChild(script);
    }
  } else {
    spot = document.createElement("DIV");
    spot.id = "serviceMenu";
    spot.innerHTML = j.html;
    document.body.appendChild(spot);
  }
}

function doShowBorgMailSys(j) {
  var spot = document.getElementById("serviceMenu");

  if (spot) {
    spot.innerHTML = j.html;

    if (j.js) {
      var old = document.getElementById(j.jsID);
      if (old) old.remove();

      var script = document.createElement("script");
      script.id = j.jsID;
      script.type = "text/javascript";
      script.textContent = j.js;
      document.head.appendChild(script);
    }
  } else {
    spot = document.createElement("DIV");
    spot.id = "serviceMenu";
    spot.innerHTML = j.html;
    document.body.appendChild(spot);
  }
}
function doShowBorgGjexSys(j) {
  var spot = document.getElementById("serviceMenu");

  if (spot) {
    spot.innerHTML = j.html;

    if (j.js) {
      var old = document.getElementById(j.jsID);
      if (old) old.remove();

      var script = document.createElement("script");
      script.id = j.jsID;
      script.type = "text/javascript";
      script.textContent = j.js;
      document.head.appendChild(script);
    }
  } else {
    spot = document.createElement("DIV");
    spot.id = "serviceMenu";
    spot.innerHTML = j.html;
    document.body.appendChild(spot);
  }
  gjexBoot();
}

function doSendBorgMailSys() {
  hideDiv(`servSidePanel`);
  hideDiv(`transactionSpot`);
  showDiv("serviceMenu");

  sendRequest({
    req: "sendBorgMailSys",
    parms: { mode: MODE }
  });
}
function doSendBorgGjexSys(base = null, quote = null) {
  hideDiv(`servSidePanel`);
  hideDiv(`transactionSpot`);
  showDiv("serviceMenu");

  var parms = { mode: MODE };
  if (base)  parms.base  = base;
  if (quote) parms.quote = quote;
  sendRequest({ req: "sendBorgGjexSys", parms: parms });
}
function doUpdateResByUrl(j) {
  console.log(`doUpdateResByUrl():: j`,j);
  var spot = document.getElementById(j.res);
  if (!spot) {
    alert("Inserting Target DIV " + j.res + " Failed");
    return;
  }

  if (!j.callback) {
    spot.innerHTML = j.html;
  } else {
    var cb = window[j.callback];
    if (typeof cb === "function") cb(j);
    else alert("callback not found:: " + j.callback);
  }

  if (j.js) {
    var old = document.getElementById(j.jsID);
    if (old) old.remove();

    var script = document.createElement("script");
    script.id = j.jsID;
    script.type = "text/javascript";
    script.textContent = j.js;
    document.head.appendChild(script);
  }
}

/************************************************************
 *  ADDRESS / WALLET FILE
 ************************************************************/

function getAddressSpot(j) {
  return (
    "<div onmouseOver='showDiv(\"changeWLink\",\"inline\");' onmouseout='hideDiv(\"changeWLink\");'>" +
    "Borg Identity: <span ID='borgIdentity'>" +
    format(j.pMUID) + "</span>" +
    " <a ID='changeWLink' style='display:none;' href='javascript:showDiv(\"walletForm\");'>Change Wallet</a></div>" +
    "<div class='infoCardClear' ID='walletForm' style='display:none;'><form> " +
    "Change Wallet <a href='javascript:hideDiv(\"walletForm\");'>Cancel</a> | " +
    "<a href='javascript:doSendWalletOptions();'>Open</a> | " +
    "<a href='javascript:doSendUseDefaultWallet();'>Open Default</a><br/>" +
    "<input onchange='changeWalletFile();' ID='wFile' type='file'>" +
    "</form></div>"
  );
}

/************************************************************
 *  ACCOUNT INFO DISPLAY
 ************************************************************/

function borgDogeEscape(value) {
  return String(value === null || value === undefined ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function borgDogeBalanceHTML(doge) {
  if (!doge) return "checking…";
  var status = doge.status || 'loading';
  var balance = borgDogeEscape(doge.balance || '0.00000000');
  if (status === 'ready') return balance + ' DOGE';
  if (status === 'loading' || status === 'idle') return 'checking…';
  if (doge.dogeAddress) {
    return balance + " DOGE <span style='color:#aaaaaa;'>(offline — last known)</span>";
  }
  return "unavailable <span style='color:#aaaaaa;'>(offline)</span>";
}

function getDogeBalanceHTML(doge) {
  var status = borgDogeEscape((doge && doge.status) || 'loading');
  var title  = doge && doge.dogeAddress
    ? " title='" + borgDogeEscape(doge.dogeAddress) + "'" : '';
  return " <span style='color:#666666;'>|</span> " +
    "<span id='dogeBalanceSpot' data-status='" + status + "'" + title + ">DOGE Balance: <span class='mkyMoney'>" +
    borgDogeBalanceHTML(doge) + "</span></span>";
}

function borgDogeAddressText(doge) {
  if (doge && doge.dogeAddress) return String(doge.dogeAddress);
  var status = doge && doge.status;
  if (!doge || status === 'loading' || status === 'idle') return 'checking…';
  return 'not available';
}

function getDogeDepositAddressHTML(doge) {
  var status = borgDogeEscape((doge && doge.status) || 'loading');
  return "<div id='dogeDepositAddressSpot' data-status='" + status +
    "' style='margin-top:0.25em;'>Doge Deposit Address: " +
    "<span class='mkyMoney' ID='dogeDepositAddress'>" +
    borgDogeEscape(borgDogeAddressText(doge)) + "</span></div>";
}

function doUpdateDogeBalance(doge) {
  var spot = document.getElementById('dogeBalanceSpot');
  if (doge && spot) {
    spot.setAttribute('data-status', doge.status || 'loading');
    if (doge.dogeAddress) spot.setAttribute('title', doge.dogeAddress);
    spot.innerHTML = 'DOGE Balance:  <span class="mkyMoney">' + borgDogeBalanceHTML(doge) + '</span>';
  }

  var addressSpot = document.getElementById('dogeDepositAddress');
  var addressWrap = document.getElementById('dogeDepositAddressSpot');
  if (addressSpot && doge) addressSpot.textContent = borgDogeAddressText(doge);
  if (addressWrap && doge) addressWrap.setAttribute('data-status', doge.status || 'loading');
}

function doShowAccountInfo(j) {
  console.log(`Borg Identity():: `,j);
  borgMUID    = j.pMUID;
  borgNic     = j.name;
  borgIcon    = j.icon;
  availShells = parseFloat(j.balance.replace(/BORG Shells/g, "").trim());
  console.log(`doShowAccountInfo()::`,borgMUID,borgNic,borgIcon);
  if (hasAccount !== true) openBorgUserEdit(true);
  var spot = document.getElementById('accountInfo');

  if (!spot) return;
  if (!j.nFarms) j.nFarms = 'No Farms Registerd ';
  var htm = "<div ID='doShowAcc' class='infoCardClear' style='width:100%'>";
  htm += '   <div id="borgClock" style="width:100%;color:#ababab;text-align:right;padding-bottom:0.5em;';
  htm += `font-family: ui-monospace, 'SF Mono', Menlo, Consolas, 'Liberation Mono', monospace;monospace; `;
  htm += 'font-size: 16px;"></div>';
  htm += "<a href='javascript:openBorgUserEdit(false);'>";
  htm += "<img ID='borgMyICON' style='width:5em;height:6em;margin:0em 0em 1.5em 1.5em;float:right;border-radius:50%;' src='" + j.icon + "'/></a>";
  htm += "Account Owner: " + format(j.name);
  htm += "🌾 Shell Farms: <a href='javascript:openRegisterBorgFarm()'>" +  format(j.nFarms) + "</a><span style='font-size:larger;'></span>"; 
  htm += getAddressSpot(j) +
         getDogeDepositAddressHTML(j.doge) +
         "<br/>Balance: " + format(j.balance) + getDogeBalanceHTML(j.doge) +
         "<br/>" + getSearchHTML() +
         "</div>";

  spot.innerHTML = htm + j.html;
}
function getSearchHTML(){
  var htm = "<form onsubmit='doSendPeerMemQry();return false;'>" +
    "<input style='width:60%;font-size:larger;background: rgba(0, 0, 0, 0.35) !important;' onkeypress='return noenter();' ID='peerMemQry' " +
    " placeholder=' Search BORG Collective Memories' type='text' name='search'/>" +
    " <input ID='peerMemBut' type='button'  value=' Search ' onclick='doSendPeerMemQry();'/> " +
    " <input ID='openWalletBut' type='button'  value=' Send BORG ' onclick='doSendWalletOptions();'/> " +
    "</form>" +
    "<div ID='Searching' style='display:none;'>" +
    "<div style='padding:.5em;display:inline;height:28px;color:#777777;' ><div class='mkyloader'></div>Searching The PeerTree...</div>" +
    "</div>"
  return htm;
}
function sendRequest(msg,extendedTime=50){
    console.log(`sendReques():: msg`,msg);
    msg.PIN = PIN;
    if (!msg.service){
      msg.service = service;
    }
    console.log('Sending:->',msg);
    msg = JSON.stringify(msg);
    console.log(msg);
    var xml  = new XMLHttpRequest();

    var url = `http://localhost:${NET_PORT}/netREQ/msg=${msg}`;
    xml.timeout   = extendedTime*1000;
    xml.ontimeout = function (){
      alert('Network Timeout Try Again Later');
      document.location.reload();
    }
    xml.onerror   = function (){
      alert('Http Access Error - Try Again Later');
      document.location.reload();
    }
    xml.open("GET", url, true);
    xml.onreadystatechange = function(){
      if (xml.readyState == 4){
        if(xml.status  == 200){
          //alert(xml.responseText);
          var j = null;
          msg = JSON.parse(msg);
          if (!(msg.req === 'getFileFromRepo' || msg.req === 'borgUpdateResByUrl')){
            try {j = JSON.parse(xml.responseText); }
            catch(err) {
              console.log('!!pars json failed::!',msg,url,err,xml.responseText);
              alert('pars json failed::! \n  '+xml.responseText);
              return;
            }
          } else {
            let r = null;
            try {
              console.log(`sendRequest():: r-> RESPONSE`,xml.responseText);
              r = JSON.parse(xml.responseText);
            } catch(e) {
              console.log(e);
            }
            j = {
              action   : 'updateResByUrl',
              res      : msg.res || msg.parms.res,
              callback : msg.callbck,
              meta     : r.res,
              html     : r.html || xml.responseText,
              js       : r.js || '',
              jsID     : r.jsID || ''
            }
          }
          console.log(`sedRequest():: response`,j);
          handleResponse(j);
          return;
        }
      }
    };
    xml.send(null);
}
function sendRequestAsync(msg, extendedTime = 50){
  return new Promise((resolve) => {
    msg.PIN = PIN;
    if (!msg.service){
      msg.service = service;
    }

    const body = JSON.stringify(msg);
    const url  = `http://localhost:${NET_PORT}/netREQ/msg=${body}`;
    const xml  = new XMLHttpRequest();

    xml.timeout = extendedTime * 1000;

    xml.ontimeout = function(){
      console.log('sendRequestAsync:: timeout', msg);
      resolve(null);
    };
    xml.onerror = function(){
      console.log('sendRequestAsync:: error', msg);
      resolve(null);
    };

    xml.open("GET", url, true);
    xml.onreadystatechange = function(){
      if (xml.readyState !== 4) return;
      if (xml.status !== 200){
        console.log('sendRequestAsync:: non-200', xml.status, xml.responseText);
        return resolve(null);
      }

      // The two special cases from sendRequest: binary/streaming responses
      // don't come back as JSON. For an async caller we can't return a raw
      // buffer through this channel, so we wrap what we got.
      if (msg.req === 'getFileFromRepo' || msg.req === 'borgUpdateResByUrl'){
        let r = null;
        try { r = JSON.parse(xml.responseText); } catch (_) {}
        return resolve({
          action   : 'updateResByUrl',
          res      : msg.res || (msg.parms && msg.parms.res),
          callback : msg.callbck,
          meta     : r ? r.res : null,
          html     : (r && r.html) || xml.responseText,
          js       : (r && r.js)   || '',
          jsID     : (r && r.jsID) || '',
          raw      : true
        });
      }

      try {
        resolve(JSON.parse(xml.responseText));
      } catch (err) {
        console.log('sendRequestAsync:: json parse failed', err, xml.responseText);
        resolve(null);
      }
    };

    xml.send(null);
  });
}
/************************************************************
 *  WALLET FILE IMPORT
 ************************************************************/

function readWalletFile(event) {
  var wal = event.target.result;

  try {
    wal = JSON.parse(wal);
    if (!wal.ownMUID || !wal.publicKey || !wal.privateKey) {
      alert('Not A Valid Wallet File');
      return;
    }
  } catch (e) {
    alert('Not A Valid Wallet File');
    return;
  }

  console.log('Wallet Loaded:', wal.ownMUID);
  hideDiv('walletForm');
  doSendUseWallet(wal);
}

function changeWalletFile() {
  var input = document.getElementById('wFile');
  var file = input.files[0];

  if (file.size > 500) {
    alert(file.name + ' Is Not A Wallet File!');
    return;
  }

  var reader = new FileReader();
  reader.addEventListener('load', readWalletFile);
  reader.readAsText(file);
}

/************************************************************
 *  SEARCH BAR HTML
 ************************************************************/

function getSearchHTML() {
  return (
    "<form onsubmit='doSendPeerMemQry();return false;'>" +
    "<input style='width:60%;font-size:larger;background:rgba(0,0,0,0.35)!important;' " +
    "onkeypress='return noenter();' ID='peerMemQry' placeholder=' Search BORG Collective Memories' " +
    "type='text' name='search'/> " +
    "<input ID='peerMemBut' type='button' value=' Search ' onclick='doSendPeerMemQry();'/> " +
    "<input ID='openWalletBut' type='button' value=' Send BORG ' onclick='doSendWalletOptions();'/> " +
    "</form>" +
    "<div ID='Searching' style='display:none;'>" +
    "<div style='padding:.5em;display:inline;height:28px;color:#777777;'>" +
    "<div class='mkyloader'></div>Searching The PeerTree...</div>" +
    "</div>"
  );
}

/************************************************************
 *  AUTOSELECT (MEMBER SEARCH)
 ************************************************************/

function doPutQryResults(j) {
  var spot = document.getElementById('putQryResults');
  if (spot) {
    console.log('Updating AutoSelect DIV',j);
    spot.innerHTML = j.html;
  }
}

function createAutoSelect(opt,autoSpot='autoSelSpot',target='putQryResults') {
  var spot = document.getElementById(autoSpot);
  console.log('autoSelSpot', spot);

  if (spot) {
    console.log(`createAutoSelect() qryAction`,qryAction);
    spot.innerHTML =
      "<h2><span style='padding:6px;background:#111111;border-radius:.5em;'>" +
      opt.title +
      "</span></h2>" +
      `<form ID='frm${target}'>` +
      `<input type='text' style='font-size:larger;' name='input${target}' ` +
      " autocomplete='off' autocorrect='off' autocapitalize='off' spellcheck='false' " +
      "placeholder='" + opt.promt + "' " +
      `oninput='doClick(event, "${opt.action}","${target}");'>` +
      `<div ID='${target}'></div>`;
  }
}

/************************************************************
 *  LOCATION AUTOCOMPLETE
 ************************************************************/

function mkyTrim(str) {
  return str.replace(/^\s+|\s+$/g, "");
}

function highlight(row) {
  var wzoutput = document.getElementById("wzline:" + row);
  wzoutput.style.background = "darkOliveGreen";
}

function undoHighlight(row) {
  var wzoutput = document.getElementById("wzline:" + row);
  wzoutput.style.background = "#232425";
}

function doClick(e, action,target='putQryResults') {
  qryAction = action;
  getMatchingList(action,target);
}

function getMatchingList(action,target) {
  var qry = document.getElementById(`frm${target}`).elements[`input${target}`].value;
  qry = mkyTrim(qry).replace(/,/g, '').replace(/-/g, '').replace(/  /g, ' ');
  const maxRows = 20;
  if (qry !== "") {
    sendRequest({
      req: action,
      parms: { mode: MODE, qry, maxRows }
    });
  } else {
    document.getElementById(target).innerHTML = "";
  }
}

/************************************************************
 *  VIDEO SHARE / PAGE OPEN
 ************************************************************/

function videoShare(id) {
  var pg = "/whzon/mbr/vidView/viewVideoPg.php?wzID=0&videoID=" + id;

  var app = MODE === "PC" ? "wzApp.php" : "mblp/wzMbl.php";

  window.open(
    "https://web." + ROOT_DOMAIN + "/whzon/" + app + "?furl=" + encodeURIComponent(pg),
    "bitMonky"
  );
}

function wzGetPage(pg) {
  document.location = "/";
  var app = MODE === "PC" ? "wzApp.php" : "mblp/wzMbl.php";
  
  window.open(
    "https://web." + ROOT_DOMAIN + "/whzon/" + app + "?furl=" + encodeURIComponent(pg),
    "bitMonky"
  );
}
function getHttpConnection(){
  var xmlhttp = null;
  if (typeof XMLHttpRequest != 'undefined'){
    try {
      xmlhttp = new XMLHttpRequest();
    } catch(e){
      xmlhttp = false;
    }
  }
  if (!xmlhttp && window.createRequest){
    try {
      xmlhttp = window.createRequest();
    } catch(e){
      xmlhttp = false;
    }
  }
  return xmlhttp;
}
/************************************************************
 *  END OF TEMPLATE
 ************************************************************/
