(function () {
    'use strict';

    /* ===== DOM ===== */
    var editor    = document.getElementById('editor');
    var saveBtn   = document.getElementById('saveBtn');
    var copyBtn   = document.getElementById('copyBtn');
    var clearBtn  = document.getElementById('clearBtn');
    var charCount = document.getElementById('charCount');
    var lineCount = document.getElementById('lineCount');
    var saveTime  = document.getElementById('lastSaveTime');
    var toast     = document.getElementById('toast');
    var cardList  = document.getElementById('cardList');
    var badge     = document.getElementById('instructionsBadge');
    var pasteOverlay = document.getElementById('pasteEmptyOverlay');

    var KEY = 'yingdao_clipboard';
    var HISTORY_KEY = 'yingdao_clipboard_history';
    var MAX_HISTORY = 50;
    var AUTO_DELAY = 3000;

    var autoTimer = null, toastTimer = null, dirty = false, stashedFormats = {};
    var historyData = [], selectedIds = new Set(), renamingId = null;

    /* ================================================================
     *  分类
     * ================================================================ */
    var CC = { web:'#4facfe', excel:'#51cf66', keyboard:'#ffa726', mouse:'#ab47bc', window:'#26c6da', file:'#ffd54f', system:'#90a4ae', ui:'#ff6b6b', database:'#5c6bc0', image:'#ec407a', text:'#9ccc65', process:'#4db6ac' };
    var CI = { web:'🌐', excel:'📊', keyboard:'⌨️', mouse:'🖱️', window:'🪟', file:'📁', system:'⚙️', ui:'🖥️', database:'🗄️', image:'🖼️', text:'📝', process:'⚡' };
    function catColor(n){return CC[n]||'#78909c'} function catIcon(n){return CI[n]||'📋'}

    /* ================================================================
     *  解析
     * ================================================================ */
    var FUNC_RE = /^([\w一-鿿]+(?:\.[\w一-鿿]+)?)\(([\s\S]*)\)\s*$/;
    function parseLine(l){var t=l.trim();if(!t)return null;var m=t.match(FUNC_RE);if(m){var f=m[1],p=m[2],d=f.lastIndexOf('.');return{type:'instruction',category:d>0?f.substring(0,d):null,action:d>0?f.substring(d+1):f,rawAction:f,paramsRaw:p,segments:tokenizeParams(p)}}return{type:'text',raw:t,segments:tokenizeText(t)}}
    function splitTop(s,sep){var d=0,st=0,r=[];for(var i=0;i<s.length;i++){var c=s[i];if(c==='('||c==='['||c==='{')d++;else if(c===')'||c===']'||c==='}')d--;else if(c===sep&&d===0){r.push(s.substring(st,i));st=i+1}}r.push(s.substring(st));return r}
    function tokenizeParams(s){if(!s)return[];var p=splitTop(s,','),segs=[];for(var i=0;i<p.length;i++){if(i>0)segs.push({type:'punctuation',text:', '});segs=segs.concat(tokenizeParam(p[i]))}return segs}
    function tokenizeParam(s){s=s.trim();if(!s)return[];var n=s.match(/^([\w一-鿿]+)\s*:=(.+)$/);if(n)return[{type:'keyword',text:n[1]},{type:'operator',text:':='},{type:'plain',text:n[2]}];return tokenizeValue(s)}
    function tokenizeValue(s){var segs=[],i=0;while(i<s.length){if(s[i]==='"'||s[i]==="'"){var q=s[i],e=s.indexOf(q,i+1);if(e===-1)e=s.length-1;segs.push({type:'string',text:s.substring(i,e+1)});i=e+1;continue}if(s[i]==='{'&&s[i+1]==='{'){var e2=s.indexOf('}}',i+2);if(e2===-1)e2=s.length-2;segs.push({type:'variable',text:s.substring(i,e2+2)});i=e2+2;continue}if(/\d/.test(s[i])&&(i===0||/[\s,=(]/.test(s[i-1]))){var e3=i;while(e3<s.length&&/[\d.eE+\-]/.test(s[e3]))e3++;segs.push({type:'number',text:s.substring(i,e3)});i=e3;continue}if(/True|False/.test(s.substring(i,i+5))){var ma=s.substring(i).match(/^(True|False)/);if(ma){segs.push({type:'keyword',text:ma[1]});i+=ma[1].length;continue}}if(/[()\[\]{},:=]/.test(s[i])){segs.push({type:'punctuation',text:s[i]});i++;continue}var e4=i+1;while(e4<s.length&&!/[()\[\]{},:="'\s]/.test(s[e4]))e4++;segs.push({type:'plain',text:s.substring(i,e4)});i=e4}return segs}
    function tokenizeText(s){var segs=[],i=0;while(i<s.length){if(s[i]==='{'&&s[i+1]==='{'){var e=s.indexOf('}}',i+2);if(e===-1)e=s.length-2;segs.push({type:'variable',text:s.substring(i,e+2)});i=e+2;continue}if(s[i]==='/'&&s[i+1]==='/'){segs.push({type:'comment',text:s.substring(i)});break}segs.push({type:'plain',text:s[i]});i++}return segs}

    /* ================================================================
     *  渲染卡片
     * ================================================================ */
    function esc(s){return !s?'':s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')}
    function renderCards(text){
        if(!text||!text.trim()){cardList.innerHTML='<div class="empty-state"><div class="empty-icon">📋</div><div class="empty-text">暂无指令</div><div class="empty-hint">从影刀复制指令后按 <kbd>Ctrl+V</kbd> 粘贴到此</div></div>';badge.textContent='0';return}
        var lines=text.split('\n'),html='',cnt=0;
        for(var i=0;i<lines.length;i++){var r=parseLine(lines[i]);if(!r)continue;if(r.type==='instruction'){cnt++;html+=renderInstr(r,cnt)}else html+=renderText(r)}
        cardList.innerHTML=html||'<div class="empty-state"><div class="empty-text">暂无指令</div></div>';badge.textContent=cnt
    }
    function renderInstr(inst,num){
        var c=catColor(inst.category),ic=catIcon(inst.category);
        var ph='';if(inst.segments&&inst.segments.length){ph='<span class="cd-params">';for(var i=0;i<inst.segments.length;i++)ph+=renderSeg(inst.segments[i]);ph+='</span>'}
        var tag=inst.category?'<span class="cd-cat-tag" style="background:'+c+'20;color:'+c+'">'+esc(inst.category)+'</span>':'';
        return '<div class="cd-card cd-card-instr" style="--card-color:'+c+'"><div class="cd-head"><span class="cd-icon">'+ic+'</span><span class="cd-name" style="color:'+c+'">'+esc(inst.action)+'</span>'+tag+'<span class="cd-num">#'+num+'</span></div><div class="cd-code"><span class="cd-funcname">'+esc(inst.rawAction)+'</span><span class="cd-punct">(</span>'+ph+'<span class="cd-punct">)</span></div></div>'
    }
    function renderText(r){var inner='';if(r.segments){for(var i=0;i<r.segments.length;i++)inner+=renderSeg(r.segments[i])}else inner=esc(r.raw);return '<div class="cd-card cd-card-text"><div class="cd-code">'+inner+'</div></div>'}
    function renderSeg(s){switch(s.type){case'string':return'<span class="cd-seg-string">'+esc(s.text)+'</span>';case'number':return'<span class="cd-seg-number">'+esc(s.text)+'</span>';case'keyword':return'<span class="cd-seg-keyword">'+esc(s.text)+'</span>';case'variable':return'<span class="cd-seg-variable">'+esc(s.text)+'</span>';case'operator':return'<span class="cd-seg-operator">'+esc(s.text)+'</span>';case'punctuation':return'<span class="cd-seg-punct">'+esc(s.text)+'</span>';case'comment':return'<span class="cd-seg-comment">'+esc(s.text)+'</span>';default:return esc(s.text)}}

    /* ================================================================
     *  启动
     * ================================================================ */
    document.addEventListener('DOMContentLoaded', init);
    function init(){loadHistory();renderCards(editor.value);updateStatistics();bindEvents();togglePasteOverlay()}

    /* ================================================================
     *  事件绑定
     * ================================================================ */
    function bindEvents(){
        saveBtn.addEventListener('click',saveData);copyBtn.addEventListener('click',copyData);clearBtn.addEventListener('click',clearData);
        document.getElementById('clearHistoryBtn').addEventListener('click',clearAllHistory);
        document.getElementById('copySelectedBtn').addEventListener('click',copySelectedHistory);
        document.getElementById('cancelSelectionBtn').addEventListener('click',cancelSelection);
        editor.addEventListener('input',function(){renderCards(editor.value);updateStatistics();togglePasteOverlay();dirty=true;stashedFormats={};resetAutoSave()});
        editor.addEventListener('paste',onPasteCapture);
        editor.addEventListener('keydown',function(e){if(e.ctrlKey&&e.key==='s'&&!e.shiftKey){e.preventDefault();saveData();return}if(e.ctrlKey&&e.shiftKey&&(e.key==='c'||e.key==='C')){e.preventDefault();copyData();return}});
        window.addEventListener('beforeunload',function(e){if(dirty){e.preventDefault();e.returnValue=''}});
    }

    /* ================================================================
     *  粘贴捕获
     * ================================================================ */
    function onPasteCapture(e){e.preventDefault();var cb=e.clipboardData;if(!cb)return;var pt='',fm={},ad=false;if(cb.types.indexOf('text/plain')!==-1){pt=cb.getData('text/plain');fm['text/plain']=pt}if(cb.types.indexOf('text/html')!==-1)fm['text/html']=cb.getData('text/html');for(var i=0;i<cb.types.length;i++){var t=cb.types[i];if(t==='text/plain'||t==='text/html')continue;if(/^text\//.test(t)){try{fm[t]=cb.getData(t)}catch(_){}}}var pa=0;for(var j=0;j<cb.items.length;j++){var it=cb.items[j],ty=it.type;if(fm[ty]!==undefined)continue;if(ty==='text/plain')continue;if(it.kind==='string'){pa++;(function(t){it.getAsString(function(s){fm[t]=s;pa--;f()})}(ty))}}function f(){if(ad||pa>0)return;ad=true;finishPaste(fm,pt)}if(pa===0){ad=true;finishPaste(fm,pt)}}
    function finishPaste(fm,pt){stashedFormats=fm;var st=editor.selectionStart,en=editor.selectionEnd;editor.value=editor.value.substring(0,st)+pt+editor.value.substring(en);editor.selectionStart=editor.selectionEnd=st+pt.length;renderCards(editor.value);updateStatistics();togglePasteOverlay();dirty=true;resetAutoSave()}

    /* ================================================================
     *  数据操作
     * ================================================================ */
    function loadData(){try{var r=localStorage.getItem(KEY);if(!r)return;var d=JSON.parse(r);if(!d||typeof d.content!=='string')return;editor.value=d.content;if(d.formats&&typeof d.formats==='object')stashedFormats=d.formats;if(d.time)updateSaveTime(d.time);dirty=false;togglePasteOverlay()}catch(_){}}
    function saveData(){saveDataInternal(editor.value);showToast('保存成功')}
    function saveDataInternal(content){var now=nowString(),payload={content:content,time:now,formats:stashedFormats};try{localStorage.setItem(KEY,JSON.stringify(payload))}catch(_){showToast('保存失败');return}updateSaveTime(now);dirty=false;addToHistory(content,stashedFormats)}
    function copyData(){var text=editor.value;if(!text){showToast('没有内容');return}if(navigator.clipboard&&navigator.clipboard.write){var items={};items['text/plain']=new Blob([text],{type:'text/plain'});if(stashedFormats['text/html'])items['text/html']=new Blob([stashedFormats['text/html']],{type:'text/html'});var sk=Object.keys(stashedFormats);for(var i=0;i<sk.length;i++){var t=sk[i];if(t==='text/plain'||t==='text/html')continue;if(/^text\//.test(t)&&typeof stashedFormats[t]==='string'){try{items[t]=new Blob([stashedFormats[t]],{type:t})}catch(_){}}}navigator.clipboard.write([new ClipboardItem(items)]).then(function(){showToast('复制成功')}).catch(function(){fallbackCopy(text)})}else fallbackCopy(text)}
    function fallbackCopy(t){try{editor.select();document.execCommand('copy');showToast('复制成功')}catch(_){showToast('复制失败')}}
    function clearData(){if(!editor.value.length)return;if(!confirm('确定删除当前指令？'))return;editor.value='';dirty=false;stashedFormats={};renderCards('');updateStatistics();togglePasteOverlay();updateSaveTime(null);try{localStorage.removeItem(KEY)}catch(_){}showToast('已清空')}

    /* ================================================================
     *  ★ 历史记录
     * ================================================================ */
    function loadHistoryFromStorage(){try{var r=localStorage.getItem(HISTORY_KEY);return r?JSON.parse(r):[]}catch(_){return[]}}
    function saveHistoryToStorage(arr){try{localStorage.setItem(HISTORY_KEY,JSON.stringify(arr))}catch(_){}}
    function loadHistory(){historyData=loadHistoryFromStorage();renderHistory()}
    function getHistorySummary(content){var fl=(content||'').trim().split('\n')[0]||'';return fl.length>60?fl.substring(0,60)+'…':fl}
    function getHistoryName(item){return item.name||item.summary||'(空)'}

    function addToHistory(content,formats){
        if(!content||!content.trim())return;
        if(historyData.length>0&&historyData[0].content===content)return;
        var now=nowString(),summary=getHistorySummary(content);
        var entry={id:Date.now()+'_'+Math.random().toString(36).slice(2,6),content:content,formats:formats||{},time:now,summary:summary,name:''};
        historyData.unshift(entry);if(historyData.length>MAX_HISTORY)historyData.length=MAX_HISTORY;
        saveHistoryToStorage(historyData);renderHistory();
    }

    function deleteHistoryItem(id){historyData=historyData.filter(function(h){return h.id!==id});selectedIds.delete(id);if(renamingId===id)renamingId=null;saveHistoryToStorage(historyData);renderHistory();updateSelectionUI()}
    function clearAllHistory(){if(historyData.length===0)return;if(!confirm('确定清空所有历史记录？'))return;historyData=[];selectedIds.clear();renamingId=null;saveHistoryToStorage(historyData);renderHistory();updateSelectionUI();showToast('历史已清空')}

    /* ---------- 重命名 ---------- */
    function startRename(id){renamingId=id;renderHistory();setTimeout(function(){var inp=document.getElementById('rename_input_'+id);if(inp){inp.focus();inp.select()}},10)}
    function finishRename(id,val){
        if(renamingId!==id)return;
        renamingId=null;
        var trimmed=(val||'').trim();
        for(var i=0;i<historyData.length;i++){if(historyData[i].id===id){historyData[i].name=trimmed;break}}
        saveHistoryToStorage(historyData);renderHistory();
    }
    function handleRenameKeydown(id,e){
        if(e.key==='Enter'){e.preventDefault();finishRename(id,e.target.value)}
        else if(e.key==='Escape'){e.preventDefault();renamingId=null;renderHistory()}
    }

    /* ---------- 选中管理 ---------- */
    function toggleHistoryItem(id){if(selectedIds.has(id))selectedIds.delete(id);else selectedIds.add(id);updateSelectionUI();renderHistory()}
    function cancelSelection(){selectedIds.clear();updateSelectionUI();renderHistory()}
    function updateSelectionUI(){
        var count=selectedIds.size,selBar=document.getElementById('selectionBar'),histActs=document.getElementById('historyActions'),selCount=document.getElementById('selectedCount');
        if(count>0){selBar.classList.remove('hidden');histActs.classList.add('hidden');selCount.textContent=count+' 条'}else{selBar.classList.add('hidden');histActs.classList.remove('hidden')}
    }

    /* ---------- 复制历史 ---------- */
    function copyHistoryItem(id){
        var item=null;for(var i=0;i<historyData.length;i++){if(historyData[i].id===id){item=historyData[i];break}}if(!item)return;var text=item.content;
        if(navigator.clipboard&&navigator.clipboard.write){var fm=item.formats||{},items={};items['text/plain']=new Blob([text],{type:'text/plain'});if(fm['text/html'])items['text/html']=new Blob([fm['text/html']],{type:'text/html'});var sk=Object.keys(fm);for(var j=0;j<sk.length;j++){var t=sk[j];if(t==='text/plain'||t==='text/html')continue;if(/^text\//.test(t)&&typeof fm[t]==='string'){try{items[t]=new Blob([fm[t]],{type:t})}catch(_){}}}navigator.clipboard.write([new ClipboardItem(items)]).then(function(){showToast('已复制')}).catch(function(){fallbackCopy(text)})}else fallbackCopy(text)
    }
    function copySelectedHistory(){
        if(selectedIds.size===0)return;var texts=[];for(var i=0;i<historyData.length;i++){if(selectedIds.has(historyData[i].id))texts.push(historyData[i].content)}if(texts.length===0)return;
        var combined=texts.join('\n\n');
        if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(combined).then(function(){showToast('已复制 '+texts.length+' 条')}).catch(function(){fallbackCopy(combined)})}else fallbackCopy(combined)
    }

    /* ---------- 渲染历史 ---------- */
    function renderHistory(){
        var list=document.getElementById('historyList'),section=document.getElementById('historySection'),badgeEl=document.getElementById('historyBadge');
        if(!badgeEl)return;
        if(historyData.length===0){badgeEl.textContent='0';list.innerHTML='<div class="empty-state" style="padding:24px 0"><div class="empty-icon" style="font-size:28px">📜</div><div class="empty-text" style="font-size:11px">暂无历史</div></div>';return}
        badgeEl.textContent=historyData.length;
        var html='';
        for(var i=0;i<historyData.length;i++){
            var h=historyData[i],sel=selectedIds.has(h.id),ren=renamingId===h.id;
            var chkCls=sel?'checked':'',itemCls=(sel?' selected':'')+(ren?' renaming':'');
            var displayName=getHistoryName(h);
            var nameHtml=ren
                ? '<input id="rename_input_'+h.id+'" class="history-name-input" type="text" value="'+esc(displayName)+'" maxlength="50" autocomplete="off" onblur="handleRenameBlur(\''+h.id+'\',this.value)" onkeydown="handleRenameKey(\''+h.id+'\',event)">'
                : '<span class="history-name" title="点击重命名">'+esc(displayName)+'</span><button class="history-rename-btn" onclick="handleStartRename(\''+h.id+'\')" title="重命名">✏️</button>';
            html+='<div class="history-item'+itemCls+'" data-id="'+h.id+'"><div class="history-checkbox '+chkCls+'" onclick="handleHistCheck(\''+h.id+'\')"></div><div class="history-info"><div class="history-time">'+esc(h.time)+'</div><div class="history-name-wrap">'+nameHtml+'</div></div><div class="history-actions"><button class="history-btn history-btn-copy" onclick="handleHistCopy(\''+h.id+'\')">复制</button><button class="history-btn history-btn-del" onclick="handleHistDel(\''+h.id+'\')">✕</button></div></div>';
        }
        list.innerHTML=html;
    }

    /* ================================================================
     *  统计 / 工具
     * ================================================================ */
    function updateStatistics(){var v=editor.value,c=v.length,l=c===0?0:v.split('\n').length;charCount.innerHTML='<span style="display:inline-block;width:5px;height:5px;border-radius:50%;background:#d1d5db;margin-right:4px;vertical-align:middle"></span> 字符 <strong style="color:#1a1b1e;font-weight:600;font-variant-numeric:tabular-nums">'+c.toLocaleString()+'</strong>';lineCount.innerHTML='<span style="display:inline-block;width:5px;height:5px;border-radius:50%;background:#d1d5db;margin-right:4px;vertical-align:middle"></span> 行 <strong style="color:#1a1b1e;font-weight:600;font-variant-numeric:tabular-nums">'+l.toLocaleString()+'</strong>'}
    function resetAutoSave(){if(autoTimer)clearTimeout(autoTimer);autoTimer=setTimeout(saveData,AUTO_DELAY)}
    function updateSaveTime(t){saveTime.innerHTML='<span style="display:inline-block;width:5px;height:5px;border-radius:50%;background:#22c55e;margin-right:4px;vertical-align:middle"></span> 最后保存 <strong style="color:#1a1b1e;font-weight:600;font-variant-numeric:tabular-nums">'+(t||'--')+'</strong>'}
    function nowString(){var d=new Date();return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())+' '+pad(d.getHours())+':'+pad(d.getMinutes())+':'+pad(d.getSeconds())}
    function pad(n){return n<10?'0'+n:''+n}
    function showToast(m){toast.querySelector('.toast-text').textContent=m;toast.classList.remove('hidden');if(toastTimer)clearTimeout(toastTimer);toastTimer=setTimeout(function(){toast.classList.add('hidden')},2000)}
    function togglePasteOverlay(){if(!pasteOverlay)return;if(editor.value.trim())pasteOverlay.classList.add('hidden');else pasteOverlay.classList.remove('hidden')}

    /* ================================================================
     *  全局暴露
     * ================================================================ */
    window.handleHistCheck=function(id){toggleHistoryItem(id)};
    window.handleHistCopy=function(id){copyHistoryItem(id)};
    window.handleHistDel=function(id){deleteHistoryItem(id)};
    window.handleStartRename=function(id){startRename(id)};
    window.handleRenameBlur=function(id,val){finishRename(id,val)};
    window.handleRenameKey=function(id,e){handleRenameKeydown(id,e)};

})();
