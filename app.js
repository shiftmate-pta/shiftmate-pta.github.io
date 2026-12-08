
(() => {
  'use strict';

  const defaults={paygScale:2,mileagePayg:'full',mileagePriorKm:'',supervisorRate:50.89,supervisorRateEffective:"2026-10-12",loadingHistoryYear:'',loadingHistoryHours:'',loadingHistoryPaid:'',rateSource:'agreement',employmentRole:'',toCommencementDate:'',fcoAppointmentDate:'',stoPromotionDate:'',previousRoleBeforeSto:'',classificationOverride:true,classification:'',manualBaseRate:0,baseRate:0,wdMult:1,satMult:1.5,sunMult:2,addHoursMult:1.84,weekendOtMult:2,publicHolidayWorkedMult:2.5,hdRate:4.87,maRate:4.87,nightRate:5.77,lease:0,gesb:0,postTax:0,annualLeaveLoadingRate:12.55,extraTax:0,employeeName:'',serviceNumber:'',customPublicHolidays:'',homeLine:'',rosterLineNumber:0,rosterLineAnchorDate:'',otTarget:1};
  const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
  const money=n=>new Intl.NumberFormat('en-AU',{style:'currency',currency:'AUD'}).format(Number(n)||0);
  const localISO=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  const parseDate=s=>new Date(s+'T00:00:00');
  const emptyDay=()=>({code:'',type:'Rostered',hd:false,start:'',finish:'',earlyStartHours:0,additionalHours:0,leaveHours:'',annualLeaveHours:0,phOrdinaryDay:'',phOrdinaryHours:'',phBenefit:'lieu',offline:false,workedRosterLine:'',offlineReason:'directed',partner:'',personalLeaveReason:'illness',bookOffHours:0,bookOffLeaveType:'',bookOffLeaveReason:'illness',scheduledStart:'',scheduledFinish:'',entered:false});
  const rangeLabel=start=>{
    const a=parseDate(start),b=new Date(a);b.setDate(a.getDate()+13);
    return `${a.toLocaleDateString('en-AU',{day:'numeric',month:'short',year:'numeric'})} – ${b.toLocaleDateString('en-AU',{day:'numeric',month:'short',year:'numeric'})}`;
  };
  const periodEndDate=start=>addRosterDays(parseDate(start),13);
  const peLabel=start=>{
    const d=periodEndDate(start);
    return `PE${String(d.getDate()).padStart(2,'0')}${String(d.getMonth()+1).padStart(2,'0')}${String(d.getFullYear()).slice(-2)}`;
  };
  const cycleDateRange=start=>{
    const a=parseDate(start),b=periodEndDate(start);
    return `${a.toLocaleDateString('en-AU',{day:'numeric',month:'short'})} – ${b.toLocaleDateString('en-AU',{day:'numeric',month:'short'})}`;
  };

  const paydayFor=PayCalc.paydayFor;
  const financialYearFor=date=>{
    const d=new Date(date),startYear=d.getMonth()>=6?d.getFullYear():d.getFullYear()-1;
    return {startYear,label:`${startYear}–${String(startYear+1).slice(-2)}`};
  };
  const cycleInFinancialYear=(cycle,startYear)=>{
    const d=parseDate(cycle.startDate);
    const fyStart=new Date(startYear,6,1);
    const fyEnd=new Date(startYear+1,5,30,23,59,59,999);
    return d>=fyStart&&d<=fyEnd;
  };

  const startOfRosterDay=d=>{const x=new Date(d);x.setHours(0,0,0,0);return x};
  const addRosterDays=(d,n)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x};
  const sundayOfRosterWeek=d=>{
    const x=startOfRosterDay(d);
    x.setDate(x.getDate()-x.getDay());
    return x;
  };
  const displayRosterStart=row=>{
    if(!row?.code)return'';
    const data=SHIFT_DATA[row.code];
    if(data?.leaveType)return'';
    return row.start||'';
  };
  const rosterVisualKind=entry=>{
    if(!entry)return'not-working';
    const row=entry.row||{};
    if(!row.code||row.type==='Off'||SHIFT_DATA[row.code]?.leaveType)return'not-working';
    return'working';
  };
  function rosterTimeline(){
    const map=new Map();
    const addCycle=(cycle,priority)=>{
      if(!cycle?.startDate||!Array.isArray(cycle.days))return;
      const start=parseDate(cycle.startDate);
      cycle.days.forEach((row,i)=>{
        const date=addRosterDays(start,i),key=localISO(date),existing=map.get(key);
        if(!existing||priority>=existing.priority){
          map.set(key,{date,key,row:{...emptyDay(),...row},cycle,priority});
        }
      });
    };
    AppStorage.loadCycles().forEach(c=>addCycle(c,1));
    addCycle(current,2);
    return map;
  }
  function rosterDisplayCode(entry){
    if(!entry?.row?.code)return'';
    if(entry.row.type==='Off'||SHIFT_DATA[entry.row.code]?.leaveType)return'';
    return entry.row.code;
  }
  function projectionRoleForSettings(settings=current.settings){
    const c=String(settings?.classification||'').toUpperCase();
    if(/^STO/.test(c))return'SENIOR_TRANSIT';
    if(/^SUP/.test(c))return'SUPERVISOR';
    return'TRANSIT';
  }
  function actualShiftPeriod(entry,date){
    const row=entry?.row||{},data=SHIFT_DATA[row.code];
    if(!row.code||row.type==='Off'||data?.leaveType)return'Off';
    let start=row.start;
    if(!start&&data?.times)start=data.times[PayCalc.dayGroup(date.getDay())]?.[0]||'';
    const hour=Number(String(start||'00:00').split(':')[0]);
    return hour<12?'Morn':'Arvo';
  }
  function homeFortnightStart(){
    const today=startOfRosterDay(new Date()),entries=rosterTimeline();
    for(const e of entries.values()){
      const st=parseDate(e.cycle?.startDate||'');
      if(!e.cycle?.startDate)continue;
      const en=addRosterDays(st,13);
      if(today>=st&&today<=en)return st;
    }
    const profile=currentProjectionProfile();
    if(profile)return projectionFortnightStartForProfile(today,profile);
    return sundayOfRosterWeek(today);
  }
  function visualDayState(date,entries=rosterTimeline()){
    const key=localISO(date),entry=entries.get(key),candidate=rosterProjectionForDate(date);
    const actualFortnight=candidate?.fortnightStart?projectionFortnightHasActual(candidate.fortnightStart,entries):Boolean(entry?.row&&(entry.row.entered||entry.row.code));
    if(actualFortnight){
      const period=actualShiftPeriod(entry,date);
      return {actual:true,projected:false,entry,period,label:rosterDisplayCode(entry),working:period!=='Off'};
    }
    if(candidate){
      return {actual:false,projected:true,entry:null,period:candidate.shiftType,label:candidate.working?(candidate.shiftType==='Morning'?'Morn':'Arvo'):'',working:candidate.working,projection:candidate};
    }
    const period=actualShiftPeriod(entry,date);
    return {actual:Boolean(entry),projected:false,entry,period,label:rosterDisplayCode(entry),working:period!=='Off'};
  }
  function renderFortnightStrip(){
    const wrap=$('#homeWeekStrip');if(!wrap)return;
    const start=homeFortnightStart(),entries=rosterTimeline(),todayKey=localISO(new Date());
    const end=addRosterDays(start,13),range=$('#homeFortnightRange');
    if(range)range.textContent=`${start.toLocaleDateString('en-AU',{day:'numeric',month:'short'})} – ${end.toLocaleDateString('en-AU',{day:'numeric',month:'short'})}`;
    wrap.innerHTML='';
    for(let week=0;week<2;week++){
      const page=document.createElement('div');page.className='fortnight-week';page.dataset.week=String(week);
      for(let j=0;j<7;j++){
        const i=week*7+j,date=addRosterDays(start,i),key=localISO(date),entry=entries.get(key),button=document.createElement('button');
        button.type='button';button.dataset.key=key;
        const period=actualShiftPeriod(entry,date),label=rosterDisplayCode(entry);
        const periodClass=period==='Morn'||period==='Morning'?'shift-morn':period==='Arvo'?'shift-arvo':'shift-off';
        button.className=`week-day actual ${periodClass} ${key===todayKey?'today':''}`;
        button.innerHTML=`${key===todayKey?'<span class="today-marker">TODAY</span>':''}<span class="week-dow">${date.toLocaleDateString('en-AU',{weekday:'short'})}</span>
          <span class="week-date">${date.getDate()}</span><strong>${label||''}</strong>`;
        button.onclick=()=>{calendarCursor=new Date(date.getFullYear(),date.getMonth(),1);go('calendar');renderCalendar(key)};
        page.appendChild(button);
      }
      wrap.appendChild(page);
    }

  }
  function projectionFortnightHasActual(start,entries=rosterTimeline()){
    for(let i=0;i<14;i++){
      const entry=entries.get(localISO(addRosterDays(start,i)));
      if(entry?.row && (entry.row.entered||entry.row.code))return true;
    }
    return false;
  }
  function projectedFortnightNetEstimate(start){
    const settings=projectedSettingsForDate(start);
    const days=Array.from({length:14},()=>({...emptyDay(),type:'Off'}));
    let shiftCount=0;
    for(let i=0;i<14;i++){
      const date=addRosterDays(start,i),p=rosterProjectionForDate(date);
      if(!p?.working)continue;
      const codes=projectedCandidateCodes(date,p.shiftType);
      if(!codes.length)continue;
      const candidates=codes.map(code=>({code,gross:projectedDayGross(date,code)})).sort((a,b)=>a.gross-b.gross);
      const code=candidates[Math.floor((candidates.length-1)/2)].code;
      days[i]={...emptyDay(),code,type:'Rostered',entered:true,phBenefit:'lieu',start:p.start||'',finish:p.finish||''};
      shiftCount++;
    }
    const result=PayCalc.calculate({startDate:localISO(start),settings,days});
    return {net:result.net,gross:result.gross,shiftCount};
  }
  function hideCalendarPaySummary(){
    const detail=$('#calendarProjectionPay');
    if(detail){detail.hidden=true;detail.innerHTML=''}
  }
  function clearCalendarSelection(){
    $$('.calendar-day').forEach(el=>el.classList.remove('selected'));
    hideCalendarPaySummary();
    const detail=$('#calendarDetail');if(detail)detail.hidden=true;
    const what=$('#whatIfPanel');if(what)what.hidden=true;whatIfState={key:'',action:'',swapFrom:''};
  }
  function renderProjectedPaySummary(date){
    const detail=$('#calendarProjectionPay');if(!detail)return;
    const entries=rosterTimeline(),start=projectionFortnightStart(date);
    if(!start||projectionFortnightHasActual(start,entries)){hideCalendarPaySummary();return}
    const end=addRosterDays(start,13),est=projectedFortnightNetEstimate(start);
    detail.hidden=false;
    detail.innerHTML=`<span class="eyebrow">Projected pay · ${start.toLocaleDateString('en-AU',{day:'numeric',month:'short'})} – ${end.toLocaleDateString('en-AU',{day:'numeric',month:'short'})}</span>
      <div class="projected-net-row"><span>Projected net payment</span><strong>${money(est.net)}</strong></div>
      <small>Planning estimate based on the projected Morn/Arvo pattern.</small>`;
  }
  function renderActualPaySummary(entry){
    const detail=$('#calendarProjectionPay');if(!detail||!entry?.cycle){hideCalendarPaySummary();return}
    const cycle=entry.cycle,start=parseDate(cycle.startDate),end=addRosterDays(start,13),result=cycleResult(cycle);
    detail.hidden=false;
    detail.innerHTML=`<span class="eyebrow">Rostered pay · ${start.toLocaleDateString('en-AU',{day:'numeric',month:'short'})} – ${end.toLocaleDateString('en-AU',{day:'numeric',month:'short'})}</span>
      <div class="projected-net-row"><span>Estimated net payment</span><strong>${money(result?.net||cycle.summary?.net||0)}</strong></div>`;
  }
  function renderOtPaySnapshot(date,otRec,entry,projection){
    const detail=$('#calendarProjectionPay');if(!detail||!otRec)return;
    const entries=rosterTimeline(),state=visualDayState(date,entries);
    const actualCycle=state.entry?.cycle||entry?.cycle||null;
    const start=actualCycle?.startDate?parseDate(actualCycle.startDate):(state.projection?.fortnightStart||projectionFortnightStartForProfile(date));
    if(!start){hideCalendarPaySummary();return}
    const end=addRosterDays(start,13),isProjected=!actualCycle;
    const baselineNet=Number(otRec.baselineNet)||0;
    const withOtNet=Number(otRec.singleNet)||baselineNet+(Number(otRec.singleNetGain)||0);
    const gain=withOtNet-baselineNet;
    detail.hidden=false;
    detail.innerHTML=`<span class="eyebrow">${isProjected?'Projected':'Rostered'} pay · ${start.toLocaleDateString('en-AU',{day:'numeric',month:'short'})} – ${end.toLocaleDateString('en-AU',{day:'numeric',month:'short'})}</span>
      <div class="ot-pay-compare">
        <div class="ot-pay-base"><span>${isProjected?'Projected':'Estimated'} net payment</span><strong>${money(baselineNet)}</strong></div>
        <div class="ot-pay-with ${otRec.stars===2?'best':'good'}"><span>With OT · ${date.toLocaleDateString('en-AU',{weekday:'short',day:'numeric',month:'short'})}${isProjected?' · Projected':''}</span><strong>${money(withOtNet)}</strong><b>+${money(gain)} net</b></div>
      </div>
      ${isProjected?'<small>Planning estimate based on the projected roster and the same pay calculation used for actual rosters.</small>':''}`;
  }
  function publicHolidayName(date){return PayCalc.waPublicHolidays(date.getFullYear(),current.settings.customPublicHolidays).get(localISO(date))||''}
  let otRecommendationCache=new Map();
  function overtimeCandidateCodes(date){
    const group=PayCalc.dayGroup(date.getDay()),home=current.settings.homeLine;
    return [...new Set(Object.entries(SHIFT_DATA).filter(([code,data])=>{
      if(!data||data.leaveType||data.line!==home||data.allowance!=='Morn/Aft'||/HIGHER DUTIES/i.test(data.name||''))return false;
      return Boolean(data.times?.[group]);
    }).map(([code])=>code))];
  }
  function projectedBaselineCycle(start){
    const settings=projectedSettingsForDate(start),days=Array.from({length:14},()=>({...emptyDay(),type:'Off'}));
    for(let i=0;i<14;i++){
      const date=addRosterDays(start,i),p=rosterProjectionForDate(date);if(!p?.working)continue;
      const codes=projectedCandidateCodes(date,p.shiftType);if(!codes.length)continue;
      const candidates=codes.map(code=>({code,gross:projectedDayGross(date,code)})).sort((a,b)=>a.gross-b.gross);
      const code=candidates[Math.floor((candidates.length-1)/2)].code;
      days[i]={...emptyDay(),code,type:'Rostered',entered:true,phBenefit:'lieu',start:p.start||'',finish:p.finish||''};
    }
    return {startDate:localISO(start),settings,days};
  }
  function combinations(items,count){
    const out=[];
    const walk=(from,pick)=>{
      if(pick.length===count){out.push([...pick]);return}
      for(let i=from;i<=items.length-(count-pick.length);i++){pick.push(items[i]);walk(i+1,pick);pick.pop()}
    };
    if(count>0&&count<=items.length)walk(0,[]);
    return out;
  }
  function applyOtCandidates(baseline,candidates){
    const trial=JSON.parse(JSON.stringify(baseline));
    trial.days=Array.from({length:14},(_,idx)=>({...emptyDay(),...(trial.days?.[idx]||{})}));
    candidates.forEach(c=>{trial.days[c.dayIndex]={...emptyDay(),code:c.code,type:'Picked-up OT',entered:true,phBenefit:'lieu'}});
    return trial;
  }
  function restPreservationForCombo(baseline,combo){
    const picked=new Set(combo.map(c=>c.dayIndex));
    const originalOff=Array.from({length:14},(_,i)=>!baseline.days?.[i]?.code||baseline.days?.[i]?.type==='Off');
    const remaining=originalOff.map((off,i)=>off&&!picked.has(i));
    const lengths=[];let run=0,longest=0,blocks=0;
    for(let i=0;i<14;i++){
      if(remaining[i]){run++;longest=Math.max(longest,run)}
      if((!remaining[i]||i===13)&&run){lengths.push(run);run=0}
    }
    blocks=lengths.length;
    // With a fixed OT target the number of remaining OFF days is constant. Sum-of-squares
    // deliberately favours keeping those days together rather than splitting a clean break.
    const quality=lengths.reduce((sum,len)=>sum+len*len,0);
    let interiorBreaks=0,otAdjacency=0;
    picked.forEach(i=>{
      if(remaining[i-1]&&remaining[i+1])interiorBreaks++;
      if(i>0&&(!originalOff[i-1]||picked.has(i-1)))otAdjacency++;
      if(i<13&&(!originalOff[i+1]||picked.has(i+1)))otAdjacency++;
    });
    return {quality,longest,blocks,interiorBreaks,otAdjacency};
  }
  function compareOtCombos(a,b){
    const netDiff=b.net-a.net;
    if(Math.abs(netDiff)>=0.01)return netDiff;
    if(b.rest.quality!==a.rest.quality)return b.rest.quality-a.rest.quality;
    if(b.rest.longest!==a.rest.longest)return b.rest.longest-a.rest.longest;
    if(a.rest.interiorBreaks!==b.rest.interiorBreaks)return a.rest.interiorBreaks-b.rest.interiorBreaks;
    if(a.rest.blocks!==b.rest.blocks)return a.rest.blocks-b.rest.blocks;
    if(b.rest.otAdjacency!==a.rest.otAdjacency)return b.rest.otAdjacency-a.rest.otAdjacency;
    return 0;
  }
  function sameOtTier(a,b){
    return Boolean(a&&b&&Math.abs(a.net-b.net)<0.01&&a.rest.quality===b.rest.quality&&a.rest.longest===b.rest.longest&&a.rest.interiorBreaks===b.rest.interiorBreaks&&a.rest.blocks===b.rest.blocks&&a.rest.otAdjacency===b.rest.otAdjacency);
  }
  function overtimeRankingForFortnight(date,entries=rosterTimeline()){
    const state=visualDayState(date,entries);
    const actualCycle=state.entry?.cycle||null;
    const start=actualCycle?.startDate?parseDate(actualCycle.startDate):(state.projection?.fortnightStart||projectionFortnightStartForProfile(date));
    if(!start)return new Map();
    const requestedTarget=Math.min(5,Math.max(1,Number(current.settings.otTarget)||1));
    const cacheKey=`${localISO(start)}|${actualCycle?.id||'projected'}|${current.settings.homeLine}|${current.settings.classification}|${current.settings.employmentRole}|${current.settings.rosterLineNumber}|${current.settings.baseRate}|${current.settings.lease}|${current.settings.gesb}|${current.settings.postTax}|${current.settings.extraTax}|${current.settings.paygScale}|${requestedTarget}`;
    if(otRecommendationCache.has(cacheKey))return otRecommendationCache.get(cacheKey);
    const baseline=actualCycle?JSON.parse(JSON.stringify(actualCycle)):projectedBaselineCycle(start);
    // OT simulations always use the user's CURRENT employment settings and the
    // agreement rate effective for this fortnight. This prevents a saved cycle's
    // historical classification/rate snapshot from driving recommendations after
    // Current level has changed in Settings.
    baseline.settings=projectedSettingsForDate(start);
    const baselineResult=PayCalc.calculate(baseline),dayCandidates=[];
    for(let i=0;i<14;i++){
      const d=addRosterDays(start,i),dayState=visualDayState(d,entries);if(dayState.working)continue;
      const codes=overtimeCandidateCodes(d);if(!codes.length)continue;
      let best=null;
      for(const code of codes){
        const trial=applyOtCandidates(baseline,[{dayIndex:i,code}]);
        const result=PayCalc.calculate(trial);
        const candidate={dateKey:localISO(d),dayIndex:i,code,baselineNet:baselineResult.net,singleNet:result.net,singleGross:result.gross,singleNetGain:result.net-baselineResult.net,singleGrossGain:result.gross-baselineResult.gross};
        if(!best||candidate.singleGrossGain>best.singleGrossGain+0.005||(Math.abs(candidate.singleGrossGain-best.singleGrossGain)<0.005&&candidate.singleNetGain>best.singleNetGain))best=candidate;
      }
      if(best)dayCandidates.push(best);
    }
    const target=Math.min(requestedTarget,dayCandidates.length),ranking=new Map();
    if(!target){otRecommendationCache.set(cacheKey,ranking);return ranking}
    const comboResults=combinations(dayCandidates,target).map(combo=>{
      const result=PayCalc.calculate(applyOtCandidates(baseline,combo));
      return {combo,result,net:result.net,gross:result.gross,rest:restPreservationForCombo(baseline,combo)};
    }).sort(compareOtCombos);
    const bestCombo=comboResults[0]||null;
    const bestTier=bestCombo?comboResults.filter(c=>sameOtTier(c,bestCombo)):[];
    const secondCombo=comboResults.find(c=>!sameOtTier(c,bestCombo))||null;
    const secondTier=secondCombo?comboResults.filter(c=>sameOtTier(c,secondCombo)):[];
    const annotate=(comboResult,stars)=>{
      if(!comboResult)return;
      comboResult.combo.forEach(candidate=>{
        const existing=ranking.get(candidate.dateKey);
        if(existing&&existing.stars>=stars)return;
        const without=comboResult.combo.filter(x=>x.dateKey!==candidate.dateKey);
        const withoutNet=PayCalc.calculate(applyOtCandidates(baseline,without)).net;
        ranking.set(candidate.dateKey,{...candidate,stars,target,comboNet:comboResult.net,comboGross:comboResult.gross,netGain:comboResult.net-withoutNet,grossGain:candidate.singleGrossGain});
      });
    };
    bestTier.forEach(c=>annotate(c,2));
    secondTier.forEach(c=>annotate(c,1));
    otRecommendationCache.set(cacheKey,ranking);return ranking;
  }
  function otRecommendationForDate(date,entries=rosterTimeline()){
    const state=visualDayState(date,entries);if(state.working)return null;
    return overtimeRankingForFortnight(date,entries).get(localISO(date))||null;
  }
  function otAnalysisForDate(date,entries=rosterTimeline()){
    const state=visualDayState(date,entries);if(state.working)return null;
    const ranked=otRecommendationForDate(date,entries);if(ranked)return ranked;
    const actualCycle=state.entry?.cycle||null;
    const start=actualCycle?.startDate?parseDate(actualCycle.startDate):(state.projection?.fortnightStart||projectionFortnightStartForProfile(date));
    if(!start)return null;
    const baseline=actualCycle?JSON.parse(JSON.stringify(actualCycle)):projectedBaselineCycle(start);
    baseline.settings=projectedSettingsForDate(start);
    const dayIndex=Math.round((startOfRosterDay(date)-startOfRosterDay(start))/86400000);
    if(dayIndex<0||dayIndex>13)return null;
    const baseResult=PayCalc.calculate(baseline);let best=null;
    for(const code of overtimeCandidateCodes(date)){
      const result=PayCalc.calculate(applyOtCandidates(baseline,[{dayIndex,code}]));
      const candidate={dateKey:localISO(date),dayIndex,code,stars:0,baselineNet:baseResult.net,singleNet:result.net,singleGross:result.gross,singleNetGain:result.net-baseResult.net,singleGrossGain:result.gross-baseResult.gross};
      if(!best||candidate.singleNet>best.singleNet)best=candidate;
    }
    return best;
  }
  function otStarsForDate(date,entries=rosterTimeline()){
    return otRecommendationForDate(date,entries)?.stars||0;
  }
  function updateOtTargetNote(){
    const note=$('#otTargetNote'),target=Math.min(5,Math.max(1,Number(current.settings.otTarget)||1));
    if(note)note.textContent=`Recommendations optimised for ${target} OT shift${target===1?'':'s'} per fortnight`;
  }
  function scrollCalendarToTarget(target,behavior='smooth'){
    const wrap=$('#calendarMonths');if(!wrap||!target)return;
    const wr=wrap.getBoundingClientRect(),tr=target.getBoundingClientRect();
    const targetTop=wrap.scrollTop+(tr.top-wr.top)-Math.max(8,(wrap.clientHeight-target.offsetHeight)/2);
    wrap.scrollTo({top:Math.max(0,targetTop),behavior});
  }
  function sizeCalendarViewport(){
    const screen=$('#calendar'),nav=document.querySelector('.bottom-nav');
    if(!screen||!nav||!screen.classList.contains('active'))return;
    const top=screen.getBoundingClientRect().top,navTop=nav.getBoundingClientRect().top;
    const available=Math.floor(navTop-top-6);
    screen.style.height=`${Math.max(360,available)}px`;
  }
  let whatIfState={key:'',action:'',swapFrom:''};
  function calendarCycleForDate(date,entries=rosterTimeline()){
    const state=visualDayState(date,entries),actual=state.entry?.cycle||null;
    const start=actual?.startDate?parseDate(actual.startDate):(state.projection?.fortnightStart||projectionFortnightStartForProfile(date));
    if(!start)return null;
    const baseline=actual?JSON.parse(JSON.stringify(actual)):projectedBaselineCycle(start);
    return {baseline,start,state,dayIndex:Math.round((startOfRosterDay(date)-startOfRosterDay(start))/86400000)};
  }
  function simulateWhatIf(date,action,code='',swapDate=null){
    const info=calendarCycleForDate(date);if(!info||info.dayIndex<0||info.dayIndex>13)return null;
    const baseline=info.baseline,baseResult=PayCalc.calculate(baseline),trial=JSON.parse(JSON.stringify(baseline));
    trial.days=Array.from({length:14},(_,i)=>({...emptyDay(),...(trial.days?.[i]||{})}));
    if(action==='ot'){
      const codes=overtimeCandidateCodes(date);let best=null;
      for(const c of codes){const t=JSON.parse(JSON.stringify(trial));t.days[info.dayIndex]={...emptyDay(),code:c,type:'Picked-up OT',entered:true,phBenefit:'lieu'};const r=PayCalc.calculate(t);if(!best||r.net>best.result.net)best={trial:t,result:r,code:c}}
      if(!best)return null;return {...best,baseResult};
    }
    if(action==='off')trial.days[info.dayIndex]={...emptyDay(),type:'Off',entered:true};
    if(action==='change'&&code)trial.days[info.dayIndex]={...trial.days[info.dayIndex],code,type:'Rostered',entered:true};
    if(action==='swap'&&swapDate){const j=Math.round((startOfRosterDay(swapDate)-startOfRosterDay(info.start))/86400000);if(j<0||j>13)return null;[trial.days[info.dayIndex],trial.days[j]]=[trial.days[j],trial.days[info.dayIndex]]}
    const result=PayCalc.calculate(trial);return {trial,result,baseResult,code};
  }
  function renderWhatIfPanel(date,entry,projection){
    const panel=$('#whatIfPanel');if(!panel)return;
    const key=localISO(date),state=visualDayState(date),working=state.working;
    panel.hidden=false;whatIfState.key=key;
    const candidates=overtimeCandidateCodes(date).slice(0,30);
    const currentCode=entry?.row?.code||'';
    panel.innerHTML=`<div class="context-head"><span class="eyebrow">What if · ${date.toLocaleDateString('en-AU',{weekday:'short',day:'numeric',month:'short'})}</span><button class="context-close" type="button" data-what-close>×</button></div>
      <div class="what-if-actions">
        ${!working?'<button type="button" data-what="ot">Add OT</button>':''}
        ${working?'<button type="button" data-what="off">Make off</button>':''}
        ${working?'<button type="button" data-what="change">Change shift</button>':''}
        ${working?'<button type="button" data-what="swap">Swap</button>':''}
      </div><div class="what-if-result"><small>Hypothetical only — your roster will not be changed.</small></div>`;
    panel.querySelector('[data-what-close]').onclick=()=>{panel.hidden=true;whatIfState={key:'',action:'',swapFrom:''}};
    panel.querySelectorAll('[data-what]').forEach(btn=>btn.onclick=()=>{
      const action=btn.dataset.what,resultBox=panel.querySelector('.what-if-result');whatIfState.action=action;
      if(action==='change'){
        resultBox.innerHTML=`<label>Try shift<select id="whatIfShift"><option value="">Select shift</option>${candidates.map(c=>`<option value="${c}" ${c===currentCode?'selected':''}>${c}</option>`).join('')}</select></label><div id="whatIfCalc"></div><small>Hypothetical only — your roster will not be changed.</small>`;
        const sel=resultBox.querySelector('#whatIfShift'),calc=resultBox.querySelector('#whatIfCalc');
        sel.onchange=()=>{if(!sel.value){calc.innerHTML='';return}const sim=simulateWhatIf(date,'change',sel.value);if(sim)calc.innerHTML=whatIfResultMarkup(sim)};return;
      }
      if(action==='swap'){whatIfState.swapFrom=key;resultBox.innerHTML='<strong>Select another day in this fortnight to compare the swap.</strong><small>Nothing will be written to your roster.</small>';return}
      const sim=simulateWhatIf(date,action);if(sim)resultBox.innerHTML=whatIfResultMarkup(sim);
    });
  }
  function whatIfResultMarkup(sim){const delta=sim.result.net-sim.baseResult.net,sign=delta>=0?'+':'−';return `<div class="what-if-money"><span>Estimated net change</span><strong class="${delta>=0?'positive':'negative'}">${sign}${money(Math.abs(delta))}</strong></div><div class="what-if-new-net"><span>Fortnight net</span><b>${money(sim.result.net)}</b></div><small>Hypothetical only — your roster will not be changed.</small>`}
  function earliestSavedActualDate(){
    let earliest=null;
    const scan=cycle=>{
      if(!cycle?.startDate||!Array.isArray(cycle.days))return;
      const start=parseDate(cycle.startDate);
      cycle.days.forEach((row,i)=>{
        if(!(row?.entered??Boolean(row?.code)))return;
        const d=addRosterDays(start,i);
        if(!earliest||d<earliest)earliest=d;
      });
    };
    AppStorage.loadCycles().forEach(scan);scan(current);
    return earliest;
  }
  const monthDiff=(a,b)=>(b.getFullYear()-a.getFullYear())*12+(b.getMonth()-a.getMonth());
  let calendarWindowPast=2,calendarWindowFuture=5,calendarExpanding=false,calendarOtCompareMode=false;
  const calendarOtSelections=new Map();
  function showCalendarLoading(show){const el=$('#calendarLoading');if(el)el.hidden=!show}
  function updateCalendarOtCompareButton(){const b=$('#calendarOtCompare');if(!b)return;b.classList.toggle('active',calendarOtCompareMode);b.textContent=calendarOtCompareMode?'Done':'Compare OT'}
  function renderOtMultiSummary(){
    const detail=$('#calendarProjectionPay');if(!detail)return;
    if(!calendarOtSelections.size){detail.hidden=true;detail.innerHTML='';return}
    const picks=[...calendarOtSelections.values()].sort((a,b)=>a.dayIndex-b.dayIndex),first=picks[0];
    const date=parseDate(first.dateKey),state=visualDayState(date),actualCycle=state.entry?.cycle||null;
    const start=actualCycle?.startDate?parseDate(actualCycle.startDate):(state.projection?.fortnightStart||projectionFortnightStartForProfile(date));
    if(!start)return;
    const baseline=actualCycle?JSON.parse(JSON.stringify(actualCycle)):projectedBaselineCycle(start);baseline.settings=projectedSettingsForDate(start);
    const same=picks.filter(x=>{const d=parseDate(x.dateKey),st=actualCycle?.startDate?parseDate(actualCycle.startDate):(visualDayState(d).projection?.fortnightStart||projectionFortnightStartForProfile(d));return st&&localISO(st)===localISO(start)});
    const base=PayCalc.calculate(baseline),result=PayCalc.calculate(applyOtCandidates(baseline,same));
    detail.hidden=false;detail.innerHTML=`<span class="eyebrow">OT comparison · ${start.toLocaleDateString('en-AU',{day:'numeric',month:'short'})} – ${addRosterDays(start,13).toLocaleDateString('en-AU',{day:'numeric',month:'short'})}</span><div class="ot-pay-compare"><div class="ot-pay-base"><span>Estimated net</span><strong>${money(base.net)}</strong></div><div class="ot-pay-with best"><span>${same.length} OT shift${same.length===1?'':'s'} selected</span><strong>${money(result.net)}</strong><b>+${money(result.net-base.net)} net</b></div></div><button class="ghost ot-clear-selection" type="button">Clear selection</button>`;
    detail.querySelector('.ot-clear-selection').onclick=()=>{calendarOtSelections.clear();$$('.calendar-day.ot-multi-selected').forEach(x=>x.classList.remove('ot-multi-selected'));renderOtMultiSummary()};
  }

  function renderCalendar(selectedKey='',preserveScroll=''){
    sizeCalendarViewport();
    const wrap=$('#calendarMonths');if(!wrap)return;
    const previousScrollTop=wrap.scrollTop||0,previousScrollHeight=wrap.scrollHeight||0;
    otRecommendationCache=new Map();
    const entries=rosterTimeline(),today=startOfRosterDay(new Date()),todayKey=localISO(today);
    const profile=currentProjectionProfile(),status=$('#calendarProjectionStatus');updateOtTargetNote();
    if(status){
      if(profile){status.hidden=true;status.textContent=''}
      else{
        status.hidden=false;status.textContent=`Projected roster unavailable for ${current.settings.homeLine||'this home line'} at ${current.settings.classification||'the selected level'}. Actual rosters are unaffected.`;
      }
    }
    const focus=selectedKey?parseDate(selectedKey):calendarCursor;
    const focusMonth=new Date(focus.getFullYear(),focus.getMonth(),1);
    const earliest=earliestSavedActualDate();
    const earliestMonth=earliest?new Date(earliest.getFullYear(),earliest.getMonth(),1):focusMonth;
    const desiredFirst=new Date(focusMonth.getFullYear(),focusMonth.getMonth()-calendarWindowPast,1);
    const firstMonth=earliestMonth>desiredFirst?earliestMonth:desiredFirst;
    const lastMonth=new Date(focusMonth.getFullYear(),focusMonth.getMonth()+calendarWindowFuture,1);
    const monthCount=Math.max(1,monthDiff(firstMonth,lastMonth)+1);
    wrap.innerHTML='';
    for(let offset=0;offset<monthCount;offset++){
      const monthDate=new Date(firstMonth.getFullYear(),firstMonth.getMonth()+offset,1);
      const year=monthDate.getFullYear(),month=monthDate.getMonth(),daysInMonth=new Date(year,month+1,0).getDate();
      const section=document.createElement('section');section.className='calendar-month-block';section.dataset.month=`${year}-${String(month+1).padStart(2,'0')}`;
      const header=document.createElement('h3');header.className='calendar-scroll-month';header.textContent=monthDate.toLocaleDateString('en-AU',monthDate.getFullYear()===new Date().getFullYear()?{month:'short'}:{month:'short',year:'numeric'});section.appendChild(header);
      const weekdays=document.createElement('div');weekdays.className='calendar-weekdays';weekdays.innerHTML='<span>Sun</span><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span>';section.appendChild(weekdays);
      const grid=document.createElement('div');grid.className='calendar-grid';
      for(let i=0;i<monthDate.getDay();i++){const blank=document.createElement('div');blank.className='calendar-day blank';grid.appendChild(blank)}
      for(let day=1;day<=daysInMonth;day++){
        const date=new Date(year,month,day),key=localISO(date),entry=entries.get(key),row=entry?.row;
        const candidateProjection=date>=today?rosterProjectionForDate(date):null,fortnightStart=candidateProjection?.fortnightStart||null;
        const actualCycleStart=entry?.cycle?.startDate?parseDate(entry.cycle.startDate):null;
        const actualFortnight=(fortnightStart?projectionFortnightHasActual(fortnightStart,entries):false)||(actualCycleStart?projectionFortnightHasActual(actualCycleStart,entries):false);
        const projection=!actualFortnight?candidateProjection:null;
        const button=document.createElement('button');button.type='button';button.dataset.key=key;
        const state=visualDayState(date,entries),isActual=actualFortnight;
        let label=isActual?rosterDisplayCode(entry):(projection?.working?(projection.shiftType==='Morning'?'Morn':'Arvo'):'');
        const period=isActual?actualShiftPeriod(entry,date):(projection?.shiftType||'Off');
        const periodClass=period==='Morn'||period==='Morning'?'shift-morn':period==='Arvo'?'shift-arvo':'shift-off';
        const stars=otStarsForDate(date,entries),starText=stars===2?'★':stars===1?'☆':'';
        const otRec=otAnalysisForDate(date,entries);
        const cycleStartKey=entry?.cycle?.startDate||(candidateProjection?.fortnightStart?localISO(candidateProjection.fortnightStart):'');
        const cycleBoundary=cycleStartKey===key?'fortnight-start':'';
        button.className=`calendar-day ${isActual?'actual':'projected'} ${periodClass} ${cycleBoundary} ${key===todayKey?'today':''} ${key===selectedKey?'selected':''} ${otRec?'ot-recommended':''}`;
        if(calendarOtSelections.has(key))button.classList.add('ot-multi-selected');
        const front=`${key===todayKey?'<span class="today-marker">TODAY</span>':''}${starText?`<span class="ot-stars ${stars===2?'ot-best':'ot-good'}" aria-label="${stars===2?'Best OT':'Good OT'}">${starText}</span>`:''}<span class="calendar-date">${day}</span><strong>${label}</strong>`;
        const back=otRec?`<span class="ot-flip-stars ${otRec.stars===2?'ot-best':'ot-good'}">${otRec.stars===2?'★':otRec.stars===1?'☆':'OT'}</span><strong>${otRec.stars===2?'Best OT':otRec.stars===1?'Good OT':'If OT'}</strong><b>+${money(otRec.singleNetGain)}</b><small>net</small>`:'';
        button.innerHTML=otRec?`<span class="calendar-flip-inner"><span class="calendar-day-face calendar-day-front">${front}</span><span class="calendar-day-face calendar-day-back">${back}</span></span>`:front;
        button.onclick=()=>{
          if(calendarOtCompareMode){
            if(!otRec){toast('Select an available OT day');return}
            if(calendarOtSelections.has(key)){calendarOtSelections.delete(key);button.classList.remove('ot-multi-selected')}
            else{
              const candidateStart=entry?.cycle?.startDate||(projection?.fortnightStart?localISO(projection.fortnightStart):'');
              const existing=[...calendarOtSelections.values()][0];
              if(existing&&existing.fortnightStartKey&&candidateStart&&existing.fortnightStartKey!==candidateStart){toast('OT comparison is one fortnight at a time');return}
              calendarOtSelections.set(key,{...otRec,fortnightStartKey:candidateStart});button.classList.add('ot-multi-selected');
            }
            renderOtMultiSummary();return;
          }
          if(otRec){
            const wasFlipped=button.classList.contains('flipped');
            $$('.calendar-day.flipped').forEach(el=>el.classList.remove('flipped','selected'));
            const selectedData=SHIFT_DATA[row?.code];
            const isActualLeave=Boolean(isActual&&selectedData?.leaveType);
            if(wasFlipped){
              clearCalendarSelection();
              return;
            }
            button.classList.add('flipped','selected');
            if(isActualLeave)renderCalendarDetail(key,entry);else $('#calendarDetail').hidden=true;
            renderOtPaySnapshot(date,otRec,entry,projection);
            return;
          }
          $$('.calendar-day.flipped').forEach(el=>el.classList.remove('flipped','selected'));
          if(button.classList.contains('selected')){clearCalendarSelection();return}
          $$('.calendar-day').forEach(el=>el.classList.toggle('selected',el.dataset.key===key));
          if(projection){$('#calendarDetail').hidden=true;renderProjectedPaySummary(date)}
          else{renderCalendarDetail(key,entry);renderActualPaySummary(entry)}
        };
        if(cycleBoundary&&date.getDay()===0){const divider=document.createElement('div');divider.className='fortnight-divider';divider.setAttribute('aria-hidden','true');grid.appendChild(divider)}
        grid.appendChild(button);
      }
      section.appendChild(grid);wrap.appendChild(section);
    }
    $('#calendarDetail').hidden=true;hideCalendarPaySummary();
    requestAnimationFrame(()=>{
      if(preserveScroll){
        wrap.scrollTop=preserveScroll==='prepend'?Math.max(0,wrap.scrollHeight-previousScrollHeight+previousScrollTop):previousScrollTop;
        updateCalendarTodayButton();sizeCalendarViewport();return;
      }
      if(!selectedKey){
        const todayTarget=wrap.querySelector(`[data-key="${todayKey}"]`);
        if(todayTarget)scrollCalendarToTarget(todayTarget,'auto');
        updateCalendarTodayButton();sizeCalendarViewport();return;
      }
      const target=wrap.querySelector(`[data-key="${selectedKey}"]`);
      if(target)scrollCalendarToTarget(target,'auto');
      updateCalendarTodayButton();
      sizeCalendarViewport();
    });
  }
  function updateCalendarTodayButton(){
    const wrap=$('#calendarMonths'),btn=$('#calendarTodayFloat');if(!wrap||!btn)return;
    const target=wrap.querySelector(`[data-key="${localISO(new Date())}"]`);if(!target){btn.hidden=true;return}
    const wr=wrap.getBoundingClientRect(),tr=target.getBoundingClientRect();
    btn.hidden=tr.top>=wr.top+8&&tr.bottom<=wr.bottom-8;
  }
  function saveCalendarPartner(entry,key,name){
    if(!entry?.cycle?.startDate)return;
    const start=parseDate(entry.cycle.startDate),idx=Math.round((startOfRosterDay(parseDate(key))-startOfRosterDay(start))/86400000);
    if(idx<0||idx>13)return;
    const clean=String(name||'').trim();
    if(current.startDate===entry.cycle.startDate){
      current.days[idx]={...emptyDay(),...(current.days[idx]||{}),partner:clean};
      AppStorage.saveCurrent(current);
    }
    if(entry.cycle.id){
      const cycles=AppStorage.loadCycles(),ci=cycles.findIndex(c=>c.id===entry.cycle.id);
      if(ci>=0){
        cycles[ci].days[idx]={...emptyDay(),...(cycles[ci].days[idx]||{}),partner:clean};
        cycles[ci].updatedAt=new Date().toISOString();
        AppStorage.saveCycles(cycles);
      }
    }
    refreshPartnerSuggestions();
  }

  let pendingLeaveDocument=null;
  const esc=s=>String(s??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const fmtFormDate=d=>d.toLocaleDateString('en-AU',{day:'2-digit',month:'2-digit',year:'numeric'});
  function leaveBlockForEntry(key,entry){
    const selectedData=SHIFT_DATA[entry?.row?.code],row=entry?.row||{};
    const partialBookOff=Number(row.bookOffHours)>0&&row.bookOffLeaveType;
    if(!selectedData?.leaveType&&!partialBookOff)return null;
    const entries=rosterTimeline(),selectedDate=parseDate(key),leaveType=selectedData?.leaveType||row.bookOffLeaveType;
    if(partialBookOff&&!selectedData?.leaveType){
      return {leaveType,leaveEntries:[entry],start:selectedDate,end:selectedDate,hours:Number(row.bookOffHours)||0,reason:row.bookOffLeaveReason||'illness'};
    }
    const validActual=e=>Boolean(e&&(e.row?.entered??Boolean(e.row?.code)));
    const compatible=e=>{
      if(!validActual(e))return false;
      const d=SHIFT_DATA[e.row.code];
      return !e.row.code||e.row.type==='Off'||d?.leaveType===leaveType;
    };
    let left=new Date(selectedDate),right=new Date(selectedDate);
    for(let i=0;i<120;i++){const d=addRosterDays(left,-1),e=entries.get(localISO(d));if(!compatible(e))break;left=d}
    for(let i=0;i<120;i++){const d=addRosterDays(right,1),e=entries.get(localISO(d));if(!compatible(e))break;right=d}
    const leaveEntries=[];
    for(let d=new Date(left);d<=right;d=addRosterDays(d,1)){
      const e=entries.get(localISO(d)),data=SHIFT_DATA[e?.row?.code];
      if(validActual(e)&&data?.leaveType===leaveType)leaveEntries.push(e);
    }
    if(!leaveEntries.length)leaveEntries.push(entry);
    const first=leaveEntries[0],last=leaveEntries[leaveEntries.length-1];
    const hours=leaveEntries.reduce((sum,e)=>sum+leaveHoursForEntry(e),0);
    const reason=entry.row.personalLeaveReason||'illness';
    return {leaveType,leaveEntries,start:first.date,end:last.date,hours,reason};
  }
  const leaveLabel=type=>type==="easter"?"Easter Sunday additional leave":type==='annual'?'Annual Leave':type==='sick'?'Personal Leave':type==='lsl'?'Long Service Leave':type==='lwop'?'Leave Without Pay':'Other Leave';
  function leaveReasonForEntry(e){return e?.row?.personalLeaveReason||'illness'}
  function leaveHoursForEntry(e){
    return PayCalc.leaveHoursUsed(e.row,e.date,e.cycle?.settings||current.settings);
  }
  function leaveGroupsInRange(start,end){
    const entries=rosterTimeline(),groups=new Map();
    for(let d=new Date(start);d<=end;d=addRosterDays(d,1)){
      const e=entries.get(localISO(d));
      if(!e||(e.row?.entered??Boolean(e.row?.code))!==true)continue;
      const data=SHIFT_DATA[e.row.code];
      let type=data?.leaveType||'',reason='';
      let hours=0;
      if(type){
        reason=type==='sick'?leaveReasonForEntry(e):'';
        hours=leaveHoursForEntry(e);
      }else if(Number(e.row.bookOffHours)>0&&e.row.bookOffLeaveType){
        type=e.row.bookOffLeaveType;
        reason=type==='sick'?(e.row.bookOffLeaveReason||'illness'):'';
        hours=Number(e.row.bookOffHours)||0;
      }else continue;
      const key=type==='sick'?`${type}:${reason}`:type;
      if(!groups.has(key))groups.set(key,{key,leaveType:type,reason,entries:[],hours:0,start:new Date(d),end:new Date(d)});
      const g=groups.get(key);g.entries.push(e);g.hours+=hours;g.end=new Date(d);
    }
    return [...groups.values()];
  }
  function renderLeaveHoursFields(){
    if(!pendingLeaveDocument)return;
    const sv=$('#leaveFormStart')?.value,ev=$('#leaveFormEnd')?.value;if(!sv||!ev)return;
    const start=parseDate(sv),end=parseDate(ev);if(end<start)return;
    const groups=leaveGroupsInRange(start,end),wrap=$('#leaveFormHoursFields');if(!wrap)return;
    pendingLeaveDocument={...pendingLeaveDocument,start,end,groups};
    syncLeaveTypeFromGroups(groups);
    const typeSelect=$('#leaveFormType');if(typeSelect)typeSelect.disabled=groups.length>1;
    wrap.innerHTML=groups.length?groups.map((g,i)=>`<label>${esc(leaveLabel(g.leaveType))}${g.leaveType==='sick'?` — ${esc(leaveFormRow(g))}`:''} hours<input class="leave-group-hours" data-group-key="${esc(g.key)}" type="number" min="0" step="0.1" inputmode="decimal" value="${g.hours.toFixed(1)}"></label>`).join(''):`<label>Leave hours<input class="leave-group-hours manual-leave-hours" data-group-key="manual" type="number" min="0" step="0.1" inputmode="decimal" value="0.0"></label><small>No saved leave entries were found in this date range. Select the leave type and enter the hours.</small>`;
    const summary=$('#leaveFormRangeSummary');
    if(summary){summary.innerHTML=groups.length>1?`<strong>${groups.length} separate leave forms required</strong><small>${groups.map(g=>`${esc(leaveLabel(g.leaveType))} · ${g.hours.toFixed(1)} hrs`).join(' &nbsp;•&nbsp; ')}</small>`:`<strong>Review leave details</strong><small>Dates and hours are calculated from saved leave entries and can be adjusted before generating the PDF.</small>`}
  }
  function openLeaveFormFromHome(){
    const today=new Date(),key=localISO(today),entries=rosterTimeline(),entry=entries.get(key);
    pendingLeaveDocument={leaveType:'annual',leaveEntries:[],start:today,end:today,hours:0,reason:'illness',groups:[]};
    $('#leaveFormSheetTitle').textContent='Generate leave form';
    if($('#leaveFormType')){$('#leaveFormType').disabled=false;$('#leaveFormType').value=''};
    $('#leaveFormStart').value=key;$('#leaveFormEnd').value=key;
    $('#leaveFormComments').value='';$('#leaveContactable').value='yes';$('#leaveEvidence').value='no';
    renderLeaveHoursFields();$('#leaveFormSheet').hidden=false;
  }
  function openLeaveFormSheet(key,entry){
    const block=leaveBlockForEntry(key,entry);if(!block)return;
    pendingLeaveDocument=block;
    const sheet=$('#leaveFormSheet');
    $('#leaveFormSheetTitle').textContent=`${leaveLabel(block.leaveType)} application`;
    if($('#leaveFormType')){$('#leaveFormType').disabled=false;$('#leaveFormType').value=block.leaveType==='sick'?`sick:${block.reason||'illness'}`:block.leaveType};
    $('#leaveFormStart').value=localISO(block.start);$('#leaveFormEnd').value=localISO(block.end);
    $('#leaveFormComments').value='';$('#leaveContactable').value='yes';$('#leaveEvidence').value='no';
    renderLeaveHoursFields();sheet.hidden=false;
  }
  function leaveFormRow(block){
    if(block.leaveType==='annual')return 'Annual Leave';
    if(block.leaveType==='lsl')return 'Long Service Leave';
    if(block.leaveType==='sick')return block.reason==='care'?'Providing care/support to family':block.reason==='unanticipated'?'Unanticipated matter requiring immediate attention':'Illness or injury';
    return 'Other';
  }
  function selectedLeaveFormType(){
    const raw=$('#leaveFormType')?.value||'';if(!raw)return null;
    const [leaveType,reason='']=raw.split(':');return {leaveType,reason};
  }
  function syncLeaveTypeFromGroups(groups){
    const select=$('#leaveFormType');if(!select)return;
    if(groups.length===1){const g=groups[0];select.value=g.leaveType==='sick'?`sick:${g.reason||'illness'}`:g.leaveType}
  }
  async function generateLeaveForm(block){
    if(!block)return;
    const startValue=$('#leaveFormStart')?.value,endValue=$('#leaveFormEnd')?.value;
    if(!startValue||!endValue){toast('Enter the leave start and end dates');return}
    const adjustedStart=parseDate(startValue),adjustedEnd=parseDate(endValue);
    if(adjustedEnd<adjustedStart){toast('End date must be on or after start date');return}

    let groups=leaveGroupsInRange(adjustedStart,adjustedEnd);
    const selectedType=selectedLeaveFormType();
    if(groups.length<=1&&!selectedType){toast('Select the leave type');return}
    if(!groups.length){
      const hours=Math.max(0,Number($('.manual-leave-hours')?.value)||0);if(!hours){toast('Enter the leave hours');return}
      groups=[{key:'manual',leaveType:selectedType.leaveType,reason:selectedType.reason,entries:[],hours,start:adjustedStart,end:adjustedEnd}];
    }else if(groups.length===1){groups[0].leaveType=selectedType.leaveType;groups[0].reason=selectedType.reason;groups[0].key=selectedType.leaveType==='sick'?`sick:${selectedType.reason}`:selectedType.leaveType}

    $$('.leave-group-hours').forEach(input=>{
      const g=groups.find(x=>x.key===input.dataset.groupKey)||(groups.length===1?groups[0]:null),v=Number(input.value);
      if(g&&Number.isFinite(v))g.hours=Math.max(0,v);
    });

    const name=String(current.settings.employeeName||'').trim();
    const service=String(current.settings.serviceNumber||'').trim();
    const home=window.ROSTER_LINES?.[current.settings.homeLine]||current.settings.homeLine||'';
    const comments=String($('#leaveFormComments')?.value||'').trim();
    const contactable=$('#leaveContactable')?.value==='yes';
    const evidence=$('#leaveEvidence')?.value==='yes';
    const today=new Date();

    try{
      const document=await FormPdf.create('leave');
      const map=document.map;
      for(const g of groups){
        const page=await document.addPage();
        const first=g.entries[0]?.date||adjustedStart;
        const last=g.entries[g.entries.length-1]?.date||adjustedEnd;
        const rowKey=g.leaveType==='sick'?(g.reason==='care'?'care':g.reason==='unanticipated'?'unanticipated':'illness'):g.leaveType;
        const [top,bottom]=map.rows[rowKey]||map.rows.other;
        const cell=(column,label,multiline=false)=>{
          const [x,width]=map.columns[column];
          return {x,y:top+4,width,height:bottom-top-8,size:20,label,multiline};
        };
        await page.text({...map.identity.name,label:'Employee name'},name);
        await page.text({...map.identity.position,label:'Position'},FormPdf.leavePosition(current.settings.classification));
        await page.text({...map.identity.service,label:'Service number'},service);
        await page.text({...map.identity.home,label:'Home line'},home);
        await page.text(cell('start','Start date'),fmtFormDate(first));
        await page.text(cell('end','End date'),fmtFormDate(last));
        await page.text(cell('hours','Leave hours'),g.hours.toFixed(1));
        await page.text(cell('comments','Leave comments',true),comments);
        await page.text({...map.employee.name,label:'Employee name'},name);
        await page.text(map.employee.date,fmtFormDate(today));
        page.check(map.boxes.contactYes,contactable);
        page.check(map.boxes.contactNo,!contactable);
        page.check(map.boxes.evidenceYes,evidence);
        page.check(map.boxes.evidenceNo,!evidence);
      }
      await FormPdfViewer.show(await document.save(),FormPdf.filename('Leave Form',localISO(adjustedEnd),name));
      $('#leaveFormSheet').hidden=true;pendingLeaveDocument=null;
      toast(groups.length>1?`${groups.length} separate leave forms generated`:'Leave form generated');
    }catch(error){
      console.error(error);
      toast(error.message||'Could not generate leave PDF');
    }
  }

  function renderCalendarDetail(key,entry){
    const detail=$('#calendarDetail');if(!detail)return;
    $$('.calendar-day').forEach(el=>el.classList.toggle('selected',el.dataset.key===key));
    const date=parseDate(key),row=entry?.row||emptyDay(),data=SHIFT_DATA[row.code],hasBookOff=Number(row.bookOffHours)>0&&Boolean(row.bookOffLeaveType);
    const lineKey=row.offline?(row.workedRosterLine||data?.line):data?.line;
    const line=window.ROSTER_LINES?.[lineKey]||lineKey||'';
    detail.hidden=false;
    detail.innerHTML=`<span class="eyebrow">${date.toLocaleDateString('en-AU',{weekday:'long',day:'numeric',month:'long',year:'numeric'})}</span>
      <h2>${rosterDisplayCode(entry)}${data?.name&&!data?.leaveType?` — ${data.name}`:''}</h2>
      <div class="calendar-detail-grid">
        <div><span>Time</span><strong>${data?.leaveType?(data.name||'Leave'):(row.start&&row.finish?`${row.start}–${row.finish}`:'Off')}</strong></div>
        ${line&&line!=='LEAVE'?`<div><span>Line</span><strong>${line}</strong></div>`:''}
        ${(()=>{const v=rosterVariation(row,date);return v.early>0?`<div><span>Early start OT</span><strong>${v.early.toFixed(2)} hrs</strong></div>`:''})()}
        ${(()=>{const v=rosterVariation(row,date);return v.extension>0?`<div><span>Shift extension OT</span><strong>${v.extension.toFixed(2)} hrs</strong></div>`:''})()}
        ${(()=>{const v=rosterVariation(row,date);return v.forced>0?`<div><span>Built-in forced OT</span><strong>${v.forced.toFixed(2)} hrs</strong></div>`:''})()}
        ${row.code&&row.type!=='Off'&&!data?.leaveType?`<label class="calendar-partner-field"><span>Partner</span><input class="calendar-partner-input" type="text" list="partnerSuggestions" value="${String(row.partner||'').replace(/&/g,'&amp;').replace(/\"/g,'&quot;')}" placeholder="Add partner"></label>`:''}
        ${row.hd?`<div><span>Higher duties</span><strong>Yes</strong></div>`:''}
        ${row.offline?`<div><span>Offline shift</span><strong>Yes</strong></div>`:''}
        ${hasBookOff?`<div><span>Book-off</span><strong>${Number(row.bookOffHours).toFixed(2)} hrs</strong></div>`:''}
      </div>
      ${(data?.leaveType||hasBookOff)?'<button type="button" class="primary calendar-leave-form-button">Generate Leave Form</button>':''}`;
    const leaveButton=detail.querySelector('.calendar-leave-form-button');if(leaveButton)leaveButton.onclick=()=>openLeaveFormSheet(key,entry);
    const partnerInput=detail.querySelector('.calendar-partner-input');
    if(partnerInput){
      const persist=()=>saveCalendarPartner(entry,key,partnerInput.value);
      partnerInput.addEventListener('change',persist);
      partnerInput.addEventListener('blur',persist);
    }
  }


  // Projected-roster profiles are keyed by home line + roster family inferred from current level.
  // Current roster line independently selects the officer's position within that rotation.
  // Profiles are planning-only and never write to actual roster/pay data.
  const ROSTER_PROJECTION_PROFILES={
    'ARMADALE|TRANSIT':{
      label:'Armadale · Regular Transit',
      cycleAnchor:'2026-05-03',
      lineCount:72,
      dutyBase:3001,
      pattern:{
        1:['','','X','X','X','X','','','X','X','X','X','',''],
        2:['','','X','X','','','X','X','','','X','X','X','X'],
        3:['X','X','','','','','X','X','X','X','','','X','X'],
        4:['X','','','X','X','X','','','X','X','X','X','',''],
        5:['','','','','','','','','','','','','',''],
        6:['X','X','','','X','X','X','X','','','','X','X',''],
        7:['','X','X','X','X','X','','','','X','X','','','X'],
        8:['X','X','X','','','','X','X','X','','','','X','X'],
        9:['','','','','','','','','','','','','',''],
        10:['','','X','X','X','X','','','X','X','X','X','',''],
        11:['','','X','X','','','X','X','','','X','X','X','X'],
        12:['X','X','','','','','X','X','X','X','','','X','X'],
        13:['X','','','X','X','X','','','X','X','X','X','',''],
        14:['','','','','','','','','','','','','',''],
        15:['X','X','','','X','X','X','X','','','','X','X',''],
        16:['','X','X','X','X','X','','','','X','X','','','X'],
        17:['X','X','X','','','','X','X','X','','','','X','X'],
        18:['','','','','','','','','','','','','',''],
        19:['','','M','M','M','M','M','','','M','M','M','',''],
        20:['M','M','','','','M','M','M','M','','','','M','M'],
        21:['X','X','','','','','X','X','X','X','','','X','X'],
        22:['X','','','X','X','X','','','X','X','X','X','',''],
        23:['','','','','','','','','','','','','',''],
        24:['X','X','','','X','X','X','X','','','','X','X',''],
        25:['','X','X','X','X','X','','','','X','X','','','X'],
        26:['X','X','X','','','','X','X','X','','','','X','X'],
        27:['','','','','','','','','','','','','',''],
        28:['','','X','X','X','X','','','X','X','X','X','',''],
        29:['','','X','X','','','X','X','','','X','X','X','X'],
        30:['X','X','','','','','X','X','X','X','','','X','X'],
        31:['X','','','X','X','X','','','X','X','X','X','',''],
        32:['','','','','','','','','','','','','',''],
        33:['X','X','','','X','X','X','X','','','','X','X',''],
        34:['','X','X','X','X','X','','','','X','X','','','X'],
        35:['X','X','X','','','','X','X','X','','','','X','X'],
        36:['','','','','','','','','','','','','',''],
        37:['','','X','X','X','X','','','X','X','X','X','',''],
        38:['','','X','X','','','X','X','','','X','X','X','X'],
        39:['X','X','','','','','X','X','X','X','','','X','X'],
        40:['X','','','X','X','X','','','X','X','X','X','',''],
        41:['','','','','','','','','','','','','',''],
        42:['X','X','','','X','X','X','X','','','','X','X',''],
        43:['','X','X','X','X','X','','','','X','X','','','X'],
        44:['X','X','X','','','','X','X','X','','','','X','X'],
        45:['','','','','','','','','','','','','',''],
        46:['','','X','X','X','X','','','X','X','X','X','',''],
        47:['','','X','X','','','X','X','','','X','X','X','X'],
        48:['X','X','','','','','X','X','X','X','','','X','X'],
        49:['X','','','X','X','X','','','X','X','X','X','',''],
        50:['','','','','','','','','','','','','',''],
        51:['X','X','','','X','X','X','X','','','','X','X',''],
        52:['','X','X','X','X','X','','','','X','X','','','X'],
        53:['X','X','X','','','','X','X','X','','','','X','X'],
        54:['','','','','','','','','','','','','',''],
        55:['','','X','X','X','X','','','X','X','X','X','',''],
        56:['','','X','X','','','X','X','','','X','X','X','X'],
        57:['X','X','','','','','X','X','X','X','','','X','X'],
        58:['X','','','X','X','X','','','X','X','X','X','',''],
        59:['','','','','','','','','','','','','',''],
        60:['X','X','','','X','X','X','X','','','','X','X',''],
        61:['','X','X','X','X','X','','','','X','X','','','X'],
        62:['X','X','X','','','','X','X','X','','','','X','X'],
        63:['','','','','','','','','','','','','',''],
        64:['','','X','X','X','X','','','X','X','X','X','',''],
        65:['','','X','X','','','X','X','','','X','X','X','X'],
        66:['X','X','','','','','X','X','X','X','','','X','X'],
        67:['X','','','X','X','X','','','X','X','X','X','',''],
        68:['','','','','','','','','','','','','',''],
        69:['X','X','','','X','X','X','X','','','','X','X',''],
        70:['','X','X','X','X','X','','','','X','X','','','X'],
        71:['X','X','X','','','','X','X','X','','','','X','X'],
        72:['','','','','','','','','','','','','','']
      },
      times:{
        1:[null,null,['14:45','00:45'],['14:50','00:50'],['14:45','00:45'],['15:45','01:45'],null,null,['14:30','00:30'],['15:15','01:15'],['14:45','00:45'],['14:45','00:45'],null,null],
        2:[null,null,['15:00','01:00'],['14:30','00:30'],null,null,['15:45','01:45'],['14:45','00:45'],null,null,['15:15','01:15'],['14:30','00:30'],['16:45','02:45'],['15:45','01:45']],
        3:[['14:45','00:45'],['15:15','01:15'],null,null,null,null,['17:15','03:15'],['14:45','00:45'],['14:45','00:45'],['14:30','00:30'],null,null,['15:45','01:45'],['17:15','03:15']],
        4:[['15:30','01:30'],null,null,['15:00','01:00'],['14:30','00:30'],['16:45','02:45'],null,null,['14:45','00:45'],['15:00','01:00'],['14:45','00:45'],['14:45','00:45'],null,null],
        5:[null,null,null,null,null,null,null,null,null,null,null,null,null,null],
        6:[['14:45','00:45'],['14:45','00:45'],null,null,['14:50','00:50'],['15:30','01:30'],['16:45','02:45'],['14:50','00:50'],null,null,null,['15:15','01:15'],['15:45','01:45'],null],
        7:[null,['15:30','01:30'],['14:45','00:45'],['14:45','00:45'],['15:00','01:00'],['16:00','02:00'],null,null,null,['14:45','00:45'],['15:00','01:00'],null,null,['15:45','01:45']],
        8:[['14:45','00:45'],['14:30','00:30'],['15:15','01:15'],null,null,null,['15:30','01:30'],['14:45','00:45'],['14:50','00:50'],null,null,null,['16:45','02:45'],['15:45','01:45']],
        9:[null,null,null,null,null,null,null,null,null,null,null,null,null,null],
        10:[null,null,['14:50','00:50'],['14:45','00:45'],['14:45','00:45'],['17:00','03:00'],null,null,['14:45','00:45'],['15:15','01:15'],['14:45','00:45'],['15:00','01:00'],null,null],
        11:[null,null,['15:30','01:30'],['15:15','01:15'],null,null,['16:00','02:00'],['14:30','00:30'],null,null,['14:45','00:45'],['14:45','00:45'],['17:15','03:15'],['15:45','01:45']],
        12:[['14:50','00:50'],['14:45','00:45'],null,null,null,null,['17:15','03:15'],['14:50','00:50'],['14:30','00:30'],['14:45','00:45'],null,null,['15:45','01:45'],['16:00','02:00']],
        13:[['15:15','01:15'],null,null,['14:50','00:50'],['14:45','00:45'],['16:45','02:45'],null,null,['14:50','00:50'],['14:30','00:30'],['14:45','00:45'],['14:30','00:30'],null,null],
        14:[null,null,null,null,null,null,null,null,null,null,null,null,null,null],
        15:[['15:00','01:00'],['14:45','00:45'],null,null,['15:15','01:15'],['16:45','02:45'],['15:45','01:45'],['15:00','01:00'],null,null,null,['14:45','00:45'],['15:45','01:45'],null],
        16:[null,['14:45','00:45'],['15:15','01:15'],['15:30','01:30'],['15:15','01:15'],['16:15','02:15'],null,null,null,['14:50','00:50'],['14:30','00:30'],null,null,['15:45','01:45']],
        17:[['15:15','01:15'],['15:15','01:15'],['14:50','00:50'],null,null,null,['16:45','02:45'],['14:45','00:45'],['15:00','01:00'],null,null,null,['16:45','02:45'],['15:45','01:45']],
        18:[null,null,null,null,null,null,null,null,null,null,null,null,null,null],
        19:[null,null,['05:30','15:30'],['05:30','15:30'],['05:30','15:30'],['05:30','15:30'],['05:30','15:30'],null,null,['05:30','15:30'],['05:30','15:30'],['05:30','15:30'],null,null],
        20:[['05:30','15:30'],['05:30','15:30'],null,null,null,['05:30','15:30'],['05:30','15:30'],['05:30','15:30'],['05:30','15:30'],null,null,null,['05:30','15:30'],['05:30','15:30']],
        21:[['14:45','00:45'],['14:50','00:50'],null,null,null,null,['16:15','02:15'],['14:45','00:45'],['15:15','01:15'],['15:00','01:00'],null,null,['15:30','01:30'],['16:45','02:45']],
        22:[['15:15','01:15'],null,null,['14:45','00:45'],['14:50','00:50'],['17:15','03:15'],null,null,['15:15','01:15'],['14:45','00:45'],['15:00','01:00'],['14:50','00:50'],null,null],
        23:[null,null,null,null,null,null,null,null,null,null,null,null,null,null],
        24:[['14:45','00:45'],['14:50','00:50'],null,null,['14:45','00:45'],['16:00','02:00'],['16:45','02:45'],['15:15','01:15'],null,null,null,['15:00','01:00'],['16:00','02:00'],null],
        25:[null,['15:15','01:15'],['15:00','01:00'],['14:50','00:50'],['14:45','00:45'],['17:00','03:00'],null,null,null,['14:45','00:45'],['14:30','00:30'],null,null,['15:30','01:30']],
        26:[['14:45','00:45'],['14:45','00:45'],['14:45','00:45'],null,null,null,['16:15','02:15'],['14:45','00:45'],['14:45','00:45'],null,null,null,['17:00','03:00'],['16:00','02:00']],
        27:[null,null,null,null,null,null,null,null,null,null,null,null,null,null],
        28:[null,null,['14:30','00:30'],['14:45','00:45'],['14:50','00:50'],['16:30','02:30'],null,null,['14:45','00:45'],['14:45','00:45'],['14:50','00:50'],['15:15','01:15'],null,null],
        29:[null,null,['15:15','01:15'],['15:15','01:15'],null,null,['16:45','02:45'],['14:45','00:45'],null,null,['14:45','00:45'],['15:15','01:15'],['16:00','02:00'],['17:15','03:15']],
        30:[['14:30','00:30'],['14:45','00:45'],null,null,null,null,['17:15','03:15'],['15:15','01:15'],['14:45','00:45'],['15:15','01:15'],null,null,['17:15','03:15'],['16:45','02:45']],
        31:[['14:50','00:50'],null,null,['14:50','00:50'],['14:45','00:45'],['16:00','02:00'],null,null,['14:50','00:50'],['14:45','00:45'],['15:15','01:15'],['14:45','00:45'],null,null],
        32:[null,null,null,null,null,null,null,null,null,null,null,null,null,null],
        33:[['15:00','01:00'],['14:50','00:50'],null,null,['15:30','01:30'],['16:45','02:45'],['16:00','02:00'],['14:45','00:45'],null,null,null,['14:50','00:50'],['16:45','02:45'],null],
        34:[null,['14:30','00:30'],['14:50','00:50'],['14:45','00:45'],['15:15','01:15'],['16:15','02:15'],null,null,null,['14:50','00:50'],['14:45','00:45'],null,null,['16:45','02:45']],
        35:[['14:45','00:45'],['15:00','01:00'],['15:15','01:15'],null,null,null,['16:45','02:45'],['14:50','00:50'],['15:15','01:15'],null,null,null,['16:15','02:15'],['17:15','03:15']],
        36:[null,null,null,null,null,null,null,null,null,null,null,null,null,null],
        37:[null,null,['15:00','01:00'],['14:30','00:30'],['14:50','00:50'],['17:15','03:15'],null,null,['14:45','00:45'],['15:15','01:15'],['15:15','01:15'],['14:45','00:45'],null,null],
        38:[null,null,['14:45','00:45'],['14:45','00:45'],null,null,['16:30','02:30'],['14:45','00:45'],null,null,['14:45','00:45'],['15:15','01:15'],['16:15','02:15'],['16:15','02:15']],
        39:[['14:45','00:45'],['14:45','00:45'],null,null,null,null,['16:45','02:45'],['15:30','01:30'],['15:00','01:00'],['14:50','00:50'],null,null,['16:15','02:15'],['16:15','02:15']],
        40:[['15:15','01:15'],null,null,['15:00','01:00'],['14:30','00:30'],['17:00','03:00'],null,null,['14:45','00:45'],['15:00','01:00'],['14:50','00:50'],['14:45','00:45'],null,null],
        41:[null,null,null,null,null,null,null,null,null,null,null,null,null,null],
        42:[['14:30','00:30'],['14:45','00:45'],null,null,['14:45','00:45'],['15:30','01:30'],['16:00','02:00'],['14:45','00:45'],null,null,null,['14:50','00:50'],['17:00','03:00'],null],
        43:[null,['15:15','01:15'],['14:45','00:45'],['14:45','00:45'],['15:00','01:00'],['16:00','02:00'],null,null,null,['14:45','00:45'],['14:50','00:50'],null,null,['16:15','02:15']],
        44:[['15:00','01:00'],['14:30','00:30'],['14:45','00:45'],null,null,null,['15:30','01:30'],['15:15','01:15'],['15:30','01:30'],null,null,null,['16:00','02:00'],['17:15','03:15']],
        45:[null,null,null,null,null,null,null,null,null,null,null,null,null,null],
        46:[null,null,['14:30','00:30'],['14:45','00:45'],['14:45','00:45'],['17:00','03:00'],null,null,['14:45','00:45'],['14:50','00:50'],['15:00','01:00'],['15:00','01:00'],null,null],
        47:[null,null,['14:45','00:45'],['15:15','01:15'],null,null,['16:00','02:00'],['14:30','00:30'],null,null,['14:45','00:45'],['14:45','00:45'],['16:15','02:15'],['16:00','02:00']],
        48:[['14:30','00:30'],['15:00','01:00'],null,null,null,null,['17:15','03:15'],['14:50','00:50'],['14:30','00:30'],['15:30','01:30'],null,null,['16:45','02:45'],['16:15','02:15']],
        49:[['14:45','00:45'],null,null,['14:30','00:30'],['14:45','00:45'],['15:45','01:45'],null,null,['14:50','00:50'],['15:15','01:15'],['15:15','01:15'],['14:50','00:50'],null,null],
        50:[null,null,null,null,null,null,null,null,null,null,null,null,null,null],
        51:[['14:45','00:45'],['14:45','00:45'],null,null,['15:15','01:15'],['16:45','02:45'],['15:45','01:45'],['15:00','01:00'],null,null,null,['14:30','00:30'],['17:00','03:00'],null],
        52:[null,['15:00','01:00'],['14:45','00:45'],['15:00','01:00'],['14:30','00:30'],['16:15','02:15'],null,null,null,['14:45','00:45'],['15:30','01:30'],null,null,['17:15','03:15']],
        53:[['14:45','00:45'],['14:30','00:30'],['15:00','01:00'],null,null,null,['16:45','02:45'],['14:45','00:45'],['15:00','01:00'],null,null,null,['15:45','01:45'],['16:45','02:45']],
        54:[null,null,null,null,null,null,null,null,null,null,null,null,null,null],
        55:[null,null,['14:45','00:45'],['14:45','00:45'],['15:00','01:00'],['15:45','01:45'],null,null,['14:45','00:45'],['14:45','00:45'],['14:30','00:30'],['14:45','00:45'],null,null],
        56:[null,null,['14:30','00:30'],['15:00','01:00'],null,null,['16:15','02:15'],['14:45','00:45'],null,null,['14:50','00:50'],['15:30','01:30'],['16:45','02:45'],['17:15','03:15']],
        57:[['15:15','01:15'],['15:15','01:15'],null,null,null,null,['15:45','01:45'],['15:15','01:15'],['14:45','00:45'],['14:45','00:45'],null,null,['17:00','03:00'],['16:00','02:00']],
        58:[['14:45','00:45'],null,null,['14:45','00:45'],['14:45','00:45'],['15:45','01:45'],null,null,['15:15','01:15'],['14:45','00:45'],['14:45','00:45'],['14:30','00:30'],null,null],
        59:[null,null,null,null,null,null,null,null,null,null,null,null,null,null],
        60:[['14:50','00:50'],['14:45','00:45'],null,null,['15:00','01:00'],['15:45','01:45'],['17:15','03:15'],['14:30','00:30'],null,null,null,['14:45','00:45'],['15:30','01:30'],null],
        61:[null,['15:15','01:15'],['14:45','00:45'],['14:30','00:30'],['14:45','00:45'],['16:15','02:15'],null,null,null,['15:15','01:15'],['14:45','00:45'],null,null,['15:30','01:30']],
        62:[['14:50','00:50'],['15:00','01:00'],['14:45','00:45'],null,null,null,['15:45','01:45'],['15:15','01:15'],['14:30','00:30'],null,null,null,['16:30','02:30'],['16:45','02:45']],
        63:[null,null,null,null,null,null,null,null,null,null,null,null,null,null],
        64:[null,null,['14:45','00:45'],['14:45','00:45'],['14:30','00:30'],['16:45','02:45'],null,null,['14:45','00:45'],['15:00','01:00'],['15:15','01:15'],['14:45','00:45'],null,null],
        65:[null,null,['15:15','01:15'],['14:45','00:45'],null,null,['17:15','03:15'],['14:45','00:45'],null,null,['14:45','00:45'],['15:15','01:15'],['16:45','02:45'],['16:45','02:45']],
        66:[['15:00','01:00'],['14:50','00:50'],null,null,null,null,['16:15','02:15'],['15:00','01:00'],['14:45','00:45'],['14:30','00:30'],null,null,['16:15','02:15'],['16:45','02:45']],
        67:[['15:15','01:15'],null,null,['15:15','01:15'],['14:45','00:45'],['16:45','02:45'],null,null,['15:15','01:15'],['14:45','00:45'],['14:30','00:30'],['14:45','00:45'],null,null],
        68:[null,null,null,null,null,null,null,null,null,null,null,null,null,null],
        69:[['14:30','00:30'],['14:45','00:45'],null,null,['14:45','00:45'],['16:15','02:15'],['15:45','01:45'],['15:00','01:00'],null,null,null,['15:00','01:00'],['16:00','02:00'],null],
        70:[null,['14:45','00:45'],['14:50','00:50'],['15:15','01:15'],['15:15','01:15'],['16:45','02:45'],null,null,null,['14:45','00:45'],['15:00','01:00'],null,null,['16:30','02:30']],
        71:[['14:45','00:45'],['14:45','00:45'],['15:15','01:15'],null,null,null,['16:15','02:15'],['14:30','00:30'],['15:00','01:00'],null,null,null,['16:45','02:45'],['16:15','02:15']],
        72:[null,null,null,null,null,null,null,null,null,null,null,null,null,null]
      }
    },
    'ARMADALE|SENIOR_TRANSIT':{
      label:'Armadale · Senior Transit',
      cycleAnchor:'2026-08-09',
      lineCount:6,
      // Key patterns by physical roster line: Line 3 on 4–17 October 2026
      // advances into the two morning fortnights from 18 October to 14 November.
      pattern:{
        1:['','X','X','X','X','X','','','','','','X','X','X'],
        2:['X','X','','','','X','X','X','X','X','X','','',''],
        3:['','','','X','X','X','X','X','','','X','X','X',''],
        4:['','M','M','M','M','','','','','','M','M','M','M'],
        5:['M','','','','M','M','M','M','M','','','','X','X'],
        6:['X','X','X','X','','','','','X','X','X','X','','']
      }
    }
  };
  const mod=(n,m)=>((n%m)+m)%m;
  function rosterTypeForSettings(settings=current.settings){
    return projectionRoleForSettings(settings);
  }
  function projectionProfileKey(settings=current.settings){return `${settings?.homeLine||''}|${rosterTypeForSettings(settings)}`}
  function currentProjectionProfile(){
    const raw=ROSTER_PROJECTION_PROFILES[projectionProfileKey()];if(!raw)return null;
    return {...raw,cycleAnchorDate:parseDate(raw.cycleAnchor)};
  }
  function projectionFortnightStartForProfile(date,profile=currentProjectionProfile()){
    if(!profile)return null;
    const d=startOfRosterDay(date),days=Math.floor((d-profile.cycleAnchorDate)/86400000),n=Math.floor(days/14);
    return addRosterDays(profile.cycleAnchorDate,n*14);
  }
  function normalisedRosterLineAnchor(profile=currentProjectionProfile()){
    if(!profile)return null;
    const raw=String(current.settings.rosterLineAnchorDate||'');
    const candidate=/^\d{4}-\d{2}-\d{2}$/.test(raw)?parseDate(raw):profile.cycleAnchorDate;
    return projectionFortnightStartForProfile(candidate,profile);
  }
  function rosterProjectionForDate(date){
    const profile=currentProjectionProfile();if(!profile||Number(current.settings.rosterLineNumber)<1)return null;
    const d=startOfRosterDay(date),fortnightStart=projectionFortnightStartForProfile(d,profile),anchor=normalisedRosterLineAnchor(profile);
    const offset=Math.round((fortnightStart-anchor)/(14*86400000));
    const anchorLine=Math.min(profile.lineCount,Math.max(1,Number(current.settings.rosterLineNumber)||1));
    const line=mod((anchorLine-1)+offset,profile.lineCount)+1;
    const day=Math.round((d-fortnightStart)/86400000),mark=profile.pattern[line]?.[day]||'';
    const sourceTimes=profile.times?.[line]?.[day]||null;
    return {profile,line,day:day+1,mark,working:Boolean(mark),shiftType:mark==='M'?'Morning':mark==='X'?'Arvo':'Off',
      start:sourceTimes?.[0]||'',finish:sourceTimes?.[1]||'',fortnightStart};
  }
  function projectionCurrentLineToday(){const p=rosterProjectionForDate(new Date());return p?.line||null}
  function projectedSettingsForDate(date){
    const settings={...current.settings};
    const resolved=PTA_AGREEMENT.resolve(settings,date);
    settings.baseRate=resolved.baseRate;
    settings.wdMult=resolved.rules.weekday;
    settings.satMult=resolved.rules.saturday;
    settings.sunMult=resolved.rules.sunday;
    settings.addHoursMult=resolved.rules.weekdayOvertime;
    settings.weekendOtMult=resolved.rules.weekendOvertime;
    settings.publicHolidayWorkedMult=resolved.rules.publicHolidayWorked+1;
    return settings;
  }
  function projectedCandidateCodes(date,shiftType){
    const group=PayCalc.dayGroup(date.getDay()),home=current.settings.homeLine;
    return [...new Set(Object.entries(SHIFT_DATA).filter(([code,data])=>{
      if(!data||data.leaveType||data.line!==home||data.allowance!=='Morn/Aft'||/HIGHER DUTIES/i.test(data.name||''))return false;
      const times=data.times?.[group];if(!times)return false;
      const startHour=Number(String(times[0]).split(':')[0]);
      return shiftType==='Morning'?startHour<12:startHour>=12;
    }).map(([code])=>code))];
  }
  function projectedDayGross(date,code){
    const settings=projectedSettingsForDate(date),baselineDays=Array.from({length:14},()=>({...emptyDay(),type:'Off'})),candidateDays=Array.from({length:14},()=>({...emptyDay(),type:'Off'}));
    candidateDays[0]={...emptyDay(),code,type:'Rostered',entered:true,phBenefit:'lieu'};
    const startDate=localISO(date);
    return Math.max(0,PayCalc.calculate({startDate,settings,days:candidateDays}).gross-PayCalc.calculate({startDate,settings,days:baselineDays}).gross);
  }
  function projectionFortnightStart(date){
    return rosterProjectionForDate(date)?.fortnightStart||null;
  }

  function cycleResult(cycle){
    if(!cycle)return null;
    if(cycle.startDate===current.startDate&&latestResult)return latestResult;
    return PayCalc.calculate(cycle);
  }

  function availableCycles(){
    const saved=AppStorage.loadCycles().map(c=>({...c}));
    if(current?.startDate&&!saved.some(c=>c.startDate===current.startDate)){
      const result=latestResult||PayCalc.calculate(current);
      saved.push({...JSON.parse(JSON.stringify(current)),id:'current-unsaved',
        summary:{gross:result.gross,taxable:result.taxable,tax:result.tax,hours:result.hours,net:result.net,reimbursements:result.reimbursements,netHourly:result.netHourly},
        actualDeposit:'',notes:'',updatedAt:new Date().toISOString()});
    }
    return saved;
  }

  function upcomingPayCycle(){
    const today=startOfRosterDay(new Date());
    const upcoming=availableCycles().filter(c=>paydayFor(c.startDate)>=today)
      .sort((a,b)=>paydayFor(a.startDate)-paydayFor(b.startDate));
    return upcoming[0]||availableCycles().sort((a,b)=>b.startDate.localeCompare(a.startDate))[0]||null;
  }

  function loadCycleIntoRoster(cycle){
    if(!cycle)return;
    current=JSON.parse(JSON.stringify({startDate:cycle.startDate,settings:cycle.settings,days:cycle.days}));
    current.settings={...current.settings,...normaliseSettings(current.settings)};
    current.days=current.days.map(row=>({...emptyDay(),...row,entered:row.entered??Boolean(row.code)}));
    AppStorage.saveCurrent(current);
    buildRoster();
    loadSettingsIntoForm();
  }
  function cycleById(id){return availableCycles().find(c=>c.id===id)||null}
  function activeDashboardCycle(){
    return selectedPayCycleId?cycleById(selectedPayCycleId):upcomingPayCycle();
  }
  function renderHomeCycleSelector(){
    const select=$('#homeCycleSelect');if(!select)return;
    const cycles=availableCycles().sort((a,b)=>a.startDate.localeCompare(b.startDate));
    select.innerHTML=cycles.map(c=>`<option value="${c.id}">${peLabel(c.startDate)}</option>`).join('');
    let selected=activeDashboardCycle();
    if(!selected)selected=cycles[cycles.length-1]||null;
    if(selected){selectedPayCycleId=selected.id;select.value=selected.id}
    select.disabled=!cycles.length;
  }
  function selectAppCycle(id){
    const cycle=cycleById(id);if(!cycle)return;
    selectedPayCycleId=cycle.id;
    loadCycleIntoRoster(cycle);
    calendarCursor=new Date(parseDate(cycle.startDate).getFullYear(),parseDate(cycle.startDate).getMonth(),1);
    renderHomeDashboard();
    renderPayScreen();
    renderCalendar();
  }
  function renderHomeDashboard(){
    const cycle=activeDashboardCycle();
    if(cycle){
      const result=cycleResult(cycle);
      $('#homeCycleRange').textContent=cycleDateRange(cycle.startDate);
      $('#homeNet').textContent=money(result?.net||cycle.summary?.net||0);
      $('#homeCurrentPayday').textContent=`Payday ${paydayFor(cycle.startDate).toLocaleDateString('en-AU',{day:'numeric',month:'short',year:'numeric'})}`;
      const entered=(cycle.days||[]).filter(d=>(d.entered??Boolean(d.code))&&d.code).length;
      $('#homeRosterStatus').textContent=`${entered} ${entered===1?'shift':'shifts'} entered • ${Number(result?.hours||cycle.summary?.hours||0).toFixed(1)} hrs`;
    }else{
      $('#homeCycleRange').textContent='No upcoming pay';$('#homeNet').textContent=money(0);
      $('#homeCurrentPayday').textContent='Payday —';$('#homeRosterStatus').textContent='No upcoming cycle saved';
    }
    renderHomeCycleSelector();
    renderFortnightStrip();
    renderHomeSettingsSummary();
  }
  function renderHomeSettingsSummary(){
    const wrap=$('#homeSettingsChips');if(!wrap)return;
    const lineNames=window.ROSTER_LINES||{};
    const homeLabel=lineNames[current.settings.homeLine]||current.settings.homeLine||'—';
    const rosterLine=Number(current.settings.rosterLineNumber)||0,lineActive=Boolean(current.settings.classification&&current.settings.homeLine&&rosterLine>0);
    const deductions=['lease','gesb','postTax','extraTax'].filter(k=>Math.abs(Number(current.settings[k])||0)>0).length;
    const target=Math.min(5,Math.max(1,Number(current.settings.otTarget)||1));
    wrap.innerHTML=`<span class="setting-chip"><b>${current.settings.classification||'—'}</b></span>
      <span class="setting-chip"><small>Home</small><b>${homeLabel}</b></span>
      <span class="setting-chip state"><i class="status-lamp ${lineActive?'on':'off'}"></i><small>Line</small><b>${lineActive?rosterLine:'Off'}</b></span>
      <span class="setting-chip state"><i class="status-lamp ${deductions?'on':'off'}"></i><small>Deductions</small><b>${deductions?`${deductions} active`:'Off'}</b></span>
      <span class="setting-chip"><small>OT target</small><b>${target}</b></span>`;
  }
  const leaveOrder=['A/L','Sick','LSL','LWOP','ADL'];
  const rosterLineOptions=(selected='')=>Object.entries(window.ROSTER_LINES||{}).map(([value,label])=>`<option value="${value}" ${value===selected?'selected':''}>${label}</option>`).join('');
  const shiftDisplayLabels={EQA:'Elizabeth Quay Arvo',EQM:'Elizabeth Quay Morn'};
  const shiftOptionLabel=code=>{
    if(!code)return 'Off / no shift';
    const c=String(code).toUpperCase();
    if(c==='3M')return 'Delta 3 Morn';
    if(c==='3A')return 'Delta 3 Arvo';
    if(c==='3N')return 'Delta 3 Night';
    if(/^\d+[AM]$/.test(c)){
      const n=c.slice(0,-1);
      return `Delta ${n} ${c.endsWith('M')?'Morning':'Afternoon'}`;
    }
    if(/^\d+$/.test(c))return `Tango ${c}`;
    if(shiftDisplayLabels[c])return shiftDisplayLabels[c];
    return SHIFT_DATA[code]?.name||code;
  };
  const OFFLINE_CODE='OFFLINE';
  // Keep legacy generic SA available where no line-specific replacement is verified.
  const allowsGenericStandby=(code,line,selected)=>code==='SA'&&(line!=='ARMADALE'||selected==='SA');
  const allNetworkShiftOptions=(selected='',date=null)=>{
    const group=date?PayCalc.dayGroup(date.getDay()):null;
    const codes=Object.keys(SHIFT_DATA||{}).filter(code=>{
      const data=SHIFT_DATA[code];
      if(data?.leaveType||data?.training)return false;
      if(!group)return true;
      const times=data.times?.[group]||['',''];
      return Boolean(times[0]&&times[1]);
    }).sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));
    return codes.map(code=>`<option value="${code}" ${code===selected?'selected':''}>${shiftOptionLabel(code)}</option>`).join('');
  };
  const opts=(selected,line,date=null,includeOffline=false)=>{
    const group=date?PayCalc.dayGroup(date.getDay()):null;
    const normal=Object.keys(SHIFT_DATA)
      .filter(code=>{
        const data=SHIFT_DATA[code];
        if(!allowsGenericStandby(code,line,selected)&&!data.training&&data.line!==line)return false;
        if(!group)return true;
        const times=data.times?.[group]||['',''];
        return Boolean(times[0]&&times[1]);
      })
      .sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));
    const codes=['',...(includeOffline?[OFFLINE_CODE]:[]),...normal,...leaveOrder.filter(code=>SHIFT_DATA[code])];
    return codes.map(code=>`<option value="${code}" ${code===selected?'selected':''}>${code===OFFLINE_CODE?'Off-Line Shift':shiftOptionLabel(code)}</option>`).join('');
  };
  const toast=text=>{const el=$('#toast');el.textContent=text;el.classList.add('show');setTimeout(()=>el.classList.remove('show'),1600)};

  let current=AppStorage.loadCurrent()||{
    startDate:localISO(new Date()),
    settings:{...defaults},
    days:Array.from({length:14},emptyDay)
  };
  let activeCycleId=null;
  let selectedPayCycleId=null;
  let latestResult=null;
  let settingsFormBaseline=null;
  let calendarCursor=new Date();
  calendarCursor=new Date(calendarCursor.getFullYear(),calendarCursor.getMonth(),1);

  const stringSettings=new Set(['mileagePayg','mileagePriorKm','supervisorRateEffective','loadingHistoryYear','loadingHistoryHours','loadingHistoryPaid','rateSource','employmentRole','toCommencementDate','fcoAppointmentDate','stoPromotionDate','previousRoleBeforeSto','classification','employeeName','serviceNumber','customPublicHolidays','homeLine','rosterLineAnchorDate']);
  const boolSettings=new Set(['classificationOverride']);
  const normaliseSettings=raw=>Object.fromEntries(Object.keys(defaults).map(k=>{
    if(k==='mileagePayg'&&(!raw?.[k]||raw[k]==='unconfirmed'))return [k,'full'];
    if(stringSettings.has(k))return [k,String(raw?.[k]??defaults[k])];
    if(boolSettings.has(k))return [k,Boolean(raw?.[k]??defaults[k])];
    return [k,Number(raw?.[k]??defaults[k])];
  }));
  function resolveAgreementSettings(){
    const unresolved=!String(current.settings?.classification||'').trim();
    const resolved=unresolved?{classification:'',classificationLabel:'Level not set',baseRate:0,weeklyRate:0,wageEffective:'',rules:{weekday:1,saturday:1.5,sunday:2,weekdayOvertime:1.84,weekendOvertime:2,publicHolidayWorked:1.5}}:PTA_AGREEMENT.resolve(current.settings,current.startDate);
    current.settings.baseRate=resolved.baseRate;
    current.settings.wdMult=resolved.rules.weekday;
    current.settings.satMult=resolved.rules.saturday;
    current.settings.sunMult=resolved.rules.sunday;
    current.settings.addHoursMult=resolved.rules.weekdayOvertime;
    current.settings.weekendOtMult=resolved.rules.weekendOvertime;
    current.settings.publicHolidayWorkedMult=resolved.rules.publicHolidayWorked+1;
    current.resolvedAgreement=resolved;
    return resolved;
  }
  if(current.settings && current.settings.annualLeaveLoadingRate==null){
    current.settings.annualLeaveLoadingRate=12.55;
  }
  current.settings=normaliseSettings(current.settings);
  // V7.3: users select their current level directly. Agreement rates are automatic.
  current.settings.rateSource='agreement';
  current.settings.classificationOverride=true;
  resolveAgreementSettings();
  current.days=(current.days||[]).slice(0,14);
  while(current.days.length<14) current.days.push(emptyDay());
  current.days=current.days.map(row=>{
    const next={...emptyDay(),...row};
    if(row?.entered==null)next.entered=Boolean(row?.code);
    const data=SHIFT_DATA[next.code];
    if(!next.workedRosterLine){
      next.workedRosterLine=data?.line&&data.line!=='LEAVE'?data.line:(current?.settings?.homeLine||'');
    }
    next.offline=Boolean(next.workedRosterLine&&current?.settings?.homeLine&&next.workedRosterLine!==current.settings.homeLine);
    if(data&&data.line&&data.line!=='LEAVE'&&data.line!==current.settings.homeLine){
      next.offline=true;
      next.workedRosterLine=next.workedRosterLine||data.line;
    }
    return next;
  });

  function go(id){
    $$('.screen').forEach(s=>s.classList.toggle('active',s.id===id));
    $$('.nav-button').forEach(b=>b.classList.toggle('active',b.dataset.go===id));
    if(id==='settings') loadSettingsIntoForm();
    if(id==='saved') renderSaved();
    if(id==='home') renderHomeDashboard();
    if(id==='calendar'){showCalendarLoading(true);requestAnimationFrame(()=>{renderCalendar();showCalendarLoading(false);sizeCalendarViewport()})}
    if(id==='pay') renderPayScreen();
    window.scrollTo({top:0,behavior:'smooth'});
  }

  function effectiveRosterLine(card){
    return card.querySelector('.worked-line').value||current.settings.homeLine;
  }

  const effectiveShiftCode=card=>{
    const main=card.querySelector('.shift-code')?.value||'';
    return main===OFFLINE_CODE?(card.querySelector('.offline-shift-code')?.value||card.dataset.effectiveShiftCode||''):main;
  };
  const syncCardShiftDisplay=card=>{
    const code=effectiveShiftCode(card);
    const face=card.querySelector('.shift-face-code');
    if(face)face.textContent=code?(/^\d+$/.test(code)?`T${code}`:code):'OFF';
  };

  function refreshShiftOptions(card,date,selected=''){
    const line=rosterControl(card,'.worked-line')?.value||current.settings.homeLine;
    const select=card.querySelector('.shift-code');

    const isSavedOffline=selected===OFFLINE_CODE;
    const validSelected=!isSavedOffline&&selected&&SHIFT_DATA[selected]&&(
      SHIFT_DATA[selected].line==='LEAVE'||
      ((selected==='SA'||SHIFT_DATA[selected].training)&&(()=>{
        const times=SHIFT_DATA[selected].times?.[PayCalc.dayGroup(date.getDay())]||['',''];
        return Boolean(times[0]&&times[1]);
      })())||
      (SHIFT_DATA[selected].line===line&&(()=>{
        const times=SHIFT_DATA[selected].times?.[PayCalc.dayGroup(date.getDay())]||['',''];
        return Boolean(times[0]&&times[1]);
      })())
    );

    select.innerHTML=opts(isSavedOffline?OFFLINE_CODE:(validSelected?selected:''),line,date,true);
    select.value=isSavedOffline?OFFLINE_CODE:(validSelected?selected:'');

    const isOffline=line!==current.settings.homeLine;
    card.dataset.offline=String(isOffline);
    card.querySelector('.offline-reason-wrap').hidden=!isOffline;
  }

  const minutesOf=t=>{if(!t)return null;const [h,m]=t.split(':').map(Number);return h*60+m};
  const addClockMinutes=(t,delta)=>{
    const m=minutesOf(t);if(m==null)return t||'';
    const x=((m+delta)%1440+1440)%1440;
    return `${String(Math.floor(x/60)).padStart(2,'0')}:${String(x%60).padStart(2,'0')}`;
  };
  const operationalShiftType=code=>{
    if(SHIFT_DATA[code]?.standby)return 'station';
    if(SHIFT_DATA[code]?.training||SHIFT_DATA[code]?.admin)return 'other';
    const c=String(code||'').trim().toUpperCase();
    if(/^\d+[AM]$/.test(c))return 'delta';
    if(/^[A-Z]+$/.test(c))return 'station';
    if(/^\d+/.test(c))return 'tango';
    return 'other';
  };
  let pendingBookOff=null;
  function logicalShiftMinutes(start,finish){
    if(!start||!finish)return 0;
    const s=minutesOf(start),f0=minutesOf(finish),f=f0<=s?f0+1440:f0;
    return Math.max(0,f-s);
  }
  function bookOffDifference(card,date,actualStart,actualFinish){
    const code=effectiveShiftCode(card);
    const data=SHIFT_DATA[code];
    if(!data||data.leaveType||!actualStart||!actualFinish)return null;
    const nominal=rosterNominal(data,date,card.dataset);
    if(!nominal[0]||!nominal[1])return null;
    const scheduled=logicalShiftMinutes(nominal[0],nominal[1]);
    const worked=logicalShiftMinutes(actualStart,actualFinish);
    let missing=Math.max(0,scheduled-worked);
    if(data.training||data.admin){
      const start=minutesOf(actualStart),scheduledStart=minutesOf(nominal[0]);
      const aligned=start<scheduledStart-720?start+1440:start;
      missing=scheduled-Math.max(0,Math.min(aligned+worked,scheduledStart+scheduled)-Math.max(aligned,scheduledStart));
    }
    return missing>0?{scheduledStart:nominal[0],scheduledFinish:nominal[1],scheduledMinutes:scheduled,workedMinutes:worked,missingHours:missing/60}:null;
  }
  function openBookOffChoice(card,date){
    const code=effectiveShiftCode(card);
    const actualStart=rosterControl(card,'.start-time')?.value||'';
    const actualFinish=rosterControl(card,'.finish-time')?.value||'';
    const diff=bookOffDifference(card,date,actualStart,actualFinish);
    if(!diff)return;
    pendingBookOff={card,date,code,actualStart,actualFinish,...diff};
    const summary=$('#bookOffSummary');
    if(summary)summary.innerHTML=`<strong>${diff.missingHours.toFixed(2)}h difference detected</strong><small>Rostered ${diff.scheduledStart}–${diff.scheduledFinish} • Entered ${actualStart}–${actualFinish}</small>`;
    $('#bookOffLeaveType').value=card.dataset.bookOffLeaveType==='annual'?'annual':'sick';
    $('#bookOffSheet').hidden=false;
  }
  function closeBookOffChoice(){if($('#bookOffSheet'))$('#bookOffSheet').hidden=true;pendingBookOff=null}
  function confirmBookOff(){
    if(!pendingBookOff)return;
    const {card,scheduledStart,scheduledFinish,missingHours}=pendingBookOff;
    const data=SHIFT_DATA[effectiveShiftCode(card)];
    card.dataset.bookOffHours=String(data?.training||data?.admin?Math.round(missingHours*100)/100:missingHours);
    card.dataset.bookOffLeaveType=$('#bookOffLeaveType').value;
    card.dataset.bookOffLeaveReason='illness';
    card.dataset.scheduledStart=scheduledStart;
    card.dataset.scheduledFinish=scheduledFinish;
    const label=card.querySelector('.shift-time');
    if(label)label.textContent+=` • ${missingHours.toFixed(2)}h book-off`;
    closeBookOffChoice();syncCurrentFromUI();recalculate();
    toast(`${missingHours.toFixed(2)}h book-off recorded`);
  }
  function acceptRosterAdjustment(){
    if(!pendingBookOff)return;
    const {card,actualStart,actualFinish}=pendingBookOff;
    card.dataset.bookOffHours='0';card.dataset.bookOffLeaveType='';card.dataset.bookOffLeaveReason='';
    const data=SHIFT_DATA[effectiveShiftCode(card)];
    card.dataset.scheduledStart=data?.training||data?.admin?actualStart:'';
    card.dataset.scheduledFinish=data?.training||data?.admin?actualFinish:'';
    if(data?.training||data?.admin){
      rosterControl(card,'.posted-start').value=actualStart;
      rosterControl(card,'.posted-finish').value=actualFinish;
    }
    closeBookOffChoice();syncCurrentFromUI();recalculate();
    toast('Roster adjustment recorded — no leave created');
  }

  const rosterNominal=(data,date,row)=>(data.training||data.admin)&&row.scheduledStart&&row.scheduledFinish
    ? [row.scheduledStart,row.scheduledFinish]
    : data.times[PayCalc.dayGroup(date.getDay())]||['',''];

  function rosterVariation(row,date){
    const data=SHIFT_DATA[row?.code];
    if(!data||data.leaveType||row?.type==='Picked-up OT'||!row?.start||!row?.finish)return {early:0,extension:0,forced:0};
    const nominal=rosterNominal(data,date,row);
    if(!nominal[0]||!nominal[1])return {early:0,extension:0};
    const ns=minutesOf(nominal[0]), nf=minutesOf(nominal[1])+(minutesOf(nominal[1])<=ns?1440:0);
    let as=minutesOf(row.start), af=minutesOf(row.finish);
    if(af<=as)af+=1440;
    // Align an after-midnight actual start with the shift's logical day if needed.
    if(as<ns-720){as+=1440;af+=1440}
    const shiftType=operationalShiftType(row.code);
    const forced=(date.getDay()===5||date.getDay()===6) && (shiftType==='station'||shiftType==='delta') ? 1 : 0;
    return {
      early:Math.max(0,(ns-as)/60),
      extension:Math.max(0,(af-nf)/60),
      forced
    };
  }

  function applyShiftDefaults(card,date,force=false){
    const code=effectiveShiftCode(card);
    const face=card.querySelector('.shift-face-code');
    if(face)face.textContent=code?(/^\d+$/.test(code)?`T${code}`:code):'OFF';
    const data=SHIFT_DATA[code];
    const customRoster=Boolean(data?.training||data?.admin);
    const postedStart=rosterControl(card,'.posted-start');
    const postedFinish=rosterControl(card,'.posted-finish');
    const trainingKm=rosterControl(card,'.verified-training-km');
    postedStart.parentElement.hidden=postedFinish.parentElement.hidden=!customRoster;
    trainingKm.parentElement.hidden=!data?.training;
    if(card.dataset.customRosterCode&&card.dataset.customRosterCode!==code){
      card.dataset.bookOffHours='0';
      card.dataset.bookOffLeaveType='';
      trainingKm.value='';
    }
    card.dataset.customRosterCode=customRoster?code:'';
    const start=rosterControl(card,'.start-time');
    const finish=rosterControl(card,'.finish-time');
    const type=rosterControl(card,'.shift-type');
    const hd=rosterControl(card,'.higher-duties');
    const label=card.querySelector('.shift-time');
    if(!data){
      start.value='';finish.value='';type.value='Off';hd.value='no';label.textContent='Off / no shift';return;
    }
    const times=data.times[PayCalc.dayGroup(date.getDay())]||['',''];
    if(customRoster){
      if(force||!card.dataset.scheduledStart||!card.dataset.scheduledFinish){
        [card.dataset.scheduledStart,card.dataset.scheduledFinish]=times;
      }
      postedStart.value=card.dataset.scheduledStart;
      postedFinish.value=card.dataset.scheduledFinish;
    }
    if(force||!start.value||!finish.value){start.value=times[0];finish.value=times[1]}
    if(type.value==='Off') type.value='Rostered';
    if(data.autoHigherDuties) hd.value='yes';
    label.textContent=data.leaveType?`${data.name} • ${data.defaultHours||10} paid hours`:`${data.name} • ${data.location?data.location+' • ':''}${start.value}–${finish.value}`;
    const selectedData=SHIFT_DATA[effectiveShiftCode(card)];
    const leaveField=rosterControl(card,'.leave-hours-field');
    const annualPartField=rosterControl(card,'.annual-leave-portion-field');
    const personalReasonField=rosterControl(card,'.personal-leave-reason-field');
    if(leaveField)leaveField.hidden=!selectedData?.leaveType;
    if(personalReasonField)personalReasonField.hidden=selectedData?.leaveType!=='sick';
    if(annualPartField)annualPartField.hidden=selectedData?.leaveType!=='sick';

  }

  function updateRosterCardState(card){
    const code=effectiveShiftCode(card);
    const rowType=rosterControl(card,'.shift-type')?.value||'';
    const isOvertime=rowType==='Picked-up OT'||rowType==='Overtime';
    const hasRosterEntry=Boolean(code)&&rowType!=='Off';
    card.dataset.entered=String(hasRosterEntry);
    card.classList.toggle('roster-unentered',!hasRosterEntry);
    card.classList.toggle('roster-entered',hasRosterEntry&&!isOvertime);
    card.classList.toggle('roster-overtime',hasRosterEntry&&isOvertime);
    const start=rosterControl(card,'.start-time')?.value||'';
    const finish=rosterControl(card,'.finish-time')?.value||'';
    const timeEl=card.querySelector('.shift-time');
    if(timeEl)timeEl.dataset.compactTime=(hasRosterEntry&&start&&finish)?`${start}–${finish}`:'';
    const hour=Number(start.split(':')[0]);
    card.classList.toggle('shift-morn',hasRosterEntry&&Number.isFinite(hour)&&hour<12);
    card.classList.toggle('shift-arvo',hasRosterEntry&&Number.isFinite(hour)&&hour>=12);
    card.classList.toggle('shift-off',!hasRosterEntry);
  }

  function refreshPartnerSuggestions(){
    const list=$('#partnerSuggestions');if(!list)return;
    const names=new Set();
    const collect=cycle=>(cycle?.days||[]).forEach(row=>{const name=String(row?.partner||'').trim();if(name)names.add(name)});
    collect(current);AppStorage.loadCycles().forEach(collect);
    list.innerHTML=[...names].sort((a,b)=>a.localeCompare(b)).map(name=>`<option value="${name.replace(/&/g,'&amp;').replace(/"/g,'&quot;')}"></option>`).join('');
  }


  let activeShiftDetailsPortal=null;

  // Shift details move into the modal while it is open. Use this accessor for
  // roster controls so card updates and calculations keep reading those fields.
  function rosterControl(card,selector){
    return card?.querySelector(selector)||
      (activeShiftDetailsPortal?.card===card
        ? activeShiftDetailsPortal.details.querySelector(selector)
        : null);
  }

  function closeShiftDetailsPortal(){
    const active=activeShiftDetailsPortal;
    const portal=$('#shiftDetailsPortal');
    if(!active){
      if(portal)portal.hidden=true;
      document.body.classList.remove('modal-open');
      return;
    }

    const {details,parent,nextSibling,card}=active;
    if(parent){
      if(nextSibling&&nextSibling.parentNode===parent)parent.insertBefore(details,nextSibling);
      else parent.appendChild(details);
    }
    card?.classList.remove('details-portal-open');
    card?.dispatchEvent(new Event('shift-details-closed'));
    if(portal)portal.hidden=true;
    document.body.classList.remove('modal-open');
    activeShiftDetailsPortal=null;
  }

  function openShiftDetailsPortal(card){
    const portal=$('#shiftDetailsPortal');
    const stage=$('#shiftDetailsPortalStage');
    const details=card?.querySelector('.day-details');
    if(!portal||!stage||!details)return;

    closeShiftDetailsPortal();

    const parent=details.parentNode;
    const nextSibling=details.nextSibling;
    activeShiftDetailsPortal={details,parent,nextSibling,card};

    stage.replaceChildren(details);
    card.classList.add('details-portal-open');
    portal.hidden=false;
    document.body.classList.add('modal-open');

    const close=details.querySelector('.roster-detail-close');
    if(close)close.onclick=e=>{e.preventDefault();e.stopPropagation();closeShiftDetailsPortal()};

    details.scrollTop=0;
  }

  function installShiftDetailsPortal(){
    const portal=$('#shiftDetailsPortal');
    const stage=$('#shiftDetailsPortalStage');
    if(!portal||!stage||portal.dataset.installed==='true')return;
    portal.dataset.installed='true';

    portal.addEventListener('click',e=>{
      if(e.target===portal)closeShiftDetailsPortal();
    });

    let startY=0,startX=0,tracking=false;
    stage.addEventListener('touchstart',e=>{
      if(e.touches.length!==1)return;
      startY=e.touches[0].clientY;
      startX=e.touches[0].clientX;
      tracking=true;
    },{passive:true});
    stage.addEventListener('touchend',e=>{
      if(!tracking||e.changedTouches.length!==1)return;
      tracking=false;
      const dy=e.changedTouches[0].clientY-startY;
      const dx=Math.abs(e.changedTouches[0].clientX-startX);
      const details=stage.querySelector('.day-details');
      if(dy>85&&dx<65&&(!details||details.scrollTop<=2))closeShiftDetailsPortal();
    },{passive:true});
  }

  function buildRoster(){
    refreshPartnerSuggestions();
    resolveAgreementSettings();
    $('#startDate').value=current.startDate;
    const rosterEnd=addRosterDays(parseDate(current.startDate),13);
    if($('#periodEndDate'))$('#periodEndDate').value=localISO(rosterEnd);
    if($('#homeStartDate'))$('#homeStartDate').value=current.startDate;
    if($('#homeBaseRate'))$('#homeBaseRate').value=current.settings.baseRate;
    $('#rosterRange').textContent=rangeLabel(current.startDate);

    const wrap=$('#dayList');wrap.innerHTML='';
    const start=parseDate(current.startDate);

    current.days.forEach((row,i)=>{
      const date=new Date(start);date.setDate(start.getDate()+i);
      const dataForMigration=SHIFT_DATA[row.code];
      if(dataForMigration&&!dataForMigration.leaveType&&row.type!=='Picked-up OT'){
        const nominal=dataForMigration.times[PayCalc.dayGroup(date.getDay())]||['',''];
        if(Number(row.earlyStartHours)>0&&row.start===nominal[0])row.start=addClockMinutes(row.start,-Math.round(Number(row.earlyStartHours)*60));
        if(Number(row.additionalHours)>0&&row.finish===nominal[1])row.finish=addClockMinutes(row.finish,Math.round(Number(row.additionalHours)*60));
        row.earlyStartHours=0;row.additionalHours=0;
      }
      const card=document.createElement('article');card.className='day-card roster-control-module';card.dataset.entered=String(Boolean(row.entered??row.code));
      if(row.offlineShiftCode)card.dataset.effectiveShiftCode=row.offlineShiftCode;
      // Unentered cards always follow the CURRENT Home line.  A worked line is
      // only sticky after the user has actually entered a shift; otherwise an old
      // home-line value can make blank cards keep showing another line's shifts.
      const rowEntered=Boolean(row.entered??row.code);
      const initialLine=rowEntered
        ? (row.workedRosterLine||SHIFT_DATA[row.code]?.line||current.settings.homeLine||'')
        : (current.settings.homeLine||'');
      card.dataset.workedRosterLine=initialLine;
      card.dataset.bookOffHours=String(Number(row.bookOffHours)||0);
      card.dataset.bookOffLeaveType=row.bookOffLeaveType||'';
      card.dataset.bookOffLeaveReason=row.bookOffLeaveReason||'illness';
      card.dataset.scheduledStart=row.scheduledStart||'';
      card.dataset.scheduledFinish=row.scheduledFinish||'';
      card.dataset.customRosterCode=SHIFT_DATA[row.code]?.training||SHIFT_DATA[row.code]?.admin?row.code:'';
      card.innerHTML=`<div class="day-head"><div><b>${date.toLocaleDateString('en-AU',{weekday:'short',day:'numeric',month:'short'})}</b><small>Day ${i+1}</small></div><span class="day-pay">$0.00</span></div>
      <div class="day-main">
        <label class="shift-picker"><span class="shift-face-code">${(row.offlineShiftCode||row.code)?(/^\d+$/.test(row.offlineShiftCode||row.code)?`T${row.offlineShiftCode||row.code}`:row.offlineShiftCode||row.code):'OFF'}</span><select class="shift-code" aria-label="Select shift">${opts(row.offlineShiftCode?OFFLINE_CODE:row.code,initialLine,date,true)}</select></label>
        <button type="button" class="ot-toggle plain-roster-action ${row.type==='Picked-up OT'?'active':''}">OT</button><button type="button" class="details-button plain-roster-action" aria-label="Shift details">•••</button>
      </div>
      <div class="shift-time">Choose a shift to show the default time.</div>
      <button class="roster-detail-backdrop" type="button" aria-label="Close shift details"></button>
      <div class="day-details">
        <div class="roster-detail-sheet-head"><div><span class="eyebrow">Shift details</span><strong>${date.toLocaleDateString('en-AU',{weekday:'short',day:'numeric',month:'short'})}</strong></div><button type="button" class="roster-detail-close" aria-label="Close shift details">×</button></div>
        <div class="form-grid two">
          <label>Worked line<select class="worked-line">${rosterLineOptions(initialLine)}</select></label>
          <label class="offline-shift-wrap" hidden>Off-Line Shift<select class="offline-shift-code"></select></label>
          <label class="offline-reason-wrap" ${initialLine!==current.settings.homeLine?'':'hidden'}>Offline arrangement<select class="offline-reason"><option value="directed" ${(row.offlineReason||'directed')==='directed'?'selected':''}>Directed / rostered offline</option><option value="cost-neutral" ${row.offlineReason==='cost-neutral'?'selected':''}>Mutual exchange / cost neutral</option></select></label>
          <label>Type<select class="shift-type">
            <option ${row.type==='Rostered'?'selected':''}>Rostered</option>
            <option ${row.type==='Picked-up OT'?'selected':''}>Picked-up OT</option>
            <option ${row.type==='Leave'?'selected':''}>Leave</option>
            <option ${row.type==='Off'?'selected':''}>Off</option>
          </select></label>
          <label>Partner<input class="shift-partner" type="text" list="partnerSuggestions" value="${String(row.partner||'').replace(/&/g,'&amp;').replace(/"/g,'&quot;')}" placeholder="Optional"></label>
          <label>Higher duties<select class="higher-duties"><option value="no" ${row.hd?'':'selected'}>No</option><option value="yes" ${row.hd?'selected':''}>Yes</option></select></label>
          <label>Acting supervisor (picked-up OT)<input type="checkbox" class="acting-supervisor" ${row.actingSupervisor?'checked':''}></label>
          <label>Start<input class="start-time" type="time" value="${row.start||''}"></label>
          <label hidden>Posted start<input class="posted-start" type="time"></label>
          <label hidden>Posted finish<input class="posted-finish" type="time"></label>
          <label hidden>Verified training return km<input class="verified-training-km" type="number" min="0" step="0.1" value="${Number.isFinite(row.verifiedTrainingKm)?row.verifiedTrainingKm:''}"><small>Leave blank to use Schedule 2.</small></label>
          <label>Finish<input class="finish-time" type="time" value="${row.finish||''}"></label>
          <label class="personal-leave-reason-field">Personal leave reason<select class="personal-leave-reason"><option value="illness" ${(row.personalLeaveReason||'illness')==='illness'?'selected':''}>Illness or injury</option><option value="care" ${row.personalLeaveReason==='care'?'selected':''}>Providing care/support to family</option><option value="unanticipated" ${row.personalLeaveReason==='unanticipated'?'selected':''}>Unanticipated matter requiring immediate attention</option></select></label>
          <label class="leave-hours-field">Paid leave hours<input class="leave-hours" type="number" min="0" step="0.001" value="${row.leaveHours??''}" placeholder="Use shift hours"><small class="field-note">Optional override for partial-day leave.</small></label>
          <label class="annual-leave-portion-field">Annual leave portion (hrs)<input class="annual-leave-hours" type="number" min="0" step="0.001" value="${Number(row.annualLeaveHours)||0}"><small class="field-note">For a mixed sick/personal + annual leave day.</small></label>
          <label>Annual leave block commencement<input class="leave-commencement-date" type="date" value="${row.leaveCommencementDate||''}"><small>Optional for a block spanning New Year: selects the commencement-year loading cap.</small></label>
          <label>Holiday ordinary roster<select class="ph-ordinary-day"><option value="">Use entered paid-leave shift hours</option><option value="yes" ${row.phOrdinaryDay==='yes'?'selected':''}>Normally rostered to work</option><option value="no" ${row.phOrdinaryDay==='no'?'selected':''}>Genuine non-rostered day</option></select></label>
          <label>Holiday ordinary hours<input class="ph-ordinary-hours" type="number" min="0" step="0.001" value="${row.phOrdinaryHours??''}" placeholder="Use leave shift hours"><small>For a replaced rostered shift only. Genuine non-rostered days retain the applicable 8-hour entitlement.</small></label>
          <label>Public holiday worked benefit<select class="ph-benefit"><option value="lieu" ${(row.phBenefit||'lieu')==='lieu'?'selected':''}>Leave in lieu</option><option value="cash" ${row.phBenefit==='cash'?'selected':''}>Cash payment</option></select><small class="field-note">Defaults to leave in lieu; change only if cash payment applies.</small></label>
        </div>
      </div>`;
      wrap.appendChild(card);

      let settleOfflineShiftSelection=()=>{};
      const closeRosterDetails=()=>{
        card.classList.remove('open');
        settleOfflineShiftSelection();
      };
      card.querySelector('.details-button').onclick=()=>openShiftDetailsPortal(card);
      card.querySelector('.roster-detail-close').onclick=closeRosterDetails;
      card.querySelector('.roster-detail-backdrop').onclick=closeRosterDetails;
      card.querySelector('.ot-toggle').onclick=()=>{const type=rosterControl(card,'.shift-type'),btn=card.querySelector('.ot-toggle');if(!effectiveShiftCode(card)){toast('Select a shift first');return}const on=type.value==='Picked-up OT';type.value=on?'Rostered':'Picked-up OT';btn.classList.toggle('active',!on);card.dataset.entered='true';updateRosterCardState(card);syncCurrentFromUI();recalculate()};
      const offlineWrap=card.querySelector('.offline-shift-wrap'),offlineSelect=card.querySelector('.offline-shift-code');
      if(row.offlineShiftCode){
        card.dataset.effectiveShiftCode=row.offlineShiftCode;
        if(offlineWrap)offlineWrap.hidden=false;
        if(offlineSelect){
          offlineSelect.innerHTML=`<option value="">Select an off-line shift</option>${allNetworkShiftOptions(row.offlineShiftCode,date)}`;
          offlineSelect.value=row.offlineShiftCode;
        }
      }
      const shiftCodeSelect=card.querySelector('.shift-code');
      const handleShiftCodeChange=()=>{
        const main=card.querySelector('.shift-code').value;
        const offlineWrap=card.querySelector('.offline-shift-wrap');
        const offlineSelect=card.querySelector('.offline-shift-code');
        if(main===OFFLINE_CODE){
          const type=rosterControl(card,'.shift-type');
          if(type&&type.value==='Off')type.value='Rostered';
          card.dataset.offline='true';
          card.dataset.entered='false'; // no effective shift until a real code is chosen
          if(offlineWrap){
            offlineWrap.hidden=false;
            offlineSelect.innerHTML=`<option value="">Select an off-line shift</option>${allNetworkShiftOptions(offlineSelect.value,date)}`;
          }
          // Preserve the requested immediate jump; the real shift selection below
          // is what turns the card into an entered shift.
          openShiftDetailsPortal(card);
          if(offlineSelect)offlineSelect.focus();
          updateRosterCardState(card);
          syncCurrentFromUI();
          recalculate();
          return;
        }
        if(offlineWrap)offlineWrap.hidden=true;
        if(offlineSelect)offlineSelect.value='';
        delete card.dataset.effectiveShiftCode;
        card.dataset.offline='false';
        card.dataset.entered='true';
        const line=rosterControl(card,'.worked-line');
        if(line){line.value=current.settings.homeLine;card.dataset.workedRosterLine=line.value}
        refreshShiftOptions(card,date,main);
        // Rebuilding the options is needed for off-line shifts, but mobile browsers
        // can otherwise leave the selected value and card styling out of sync until
        // the roster is rebuilt. Restore the selected normal shift before deriving
        // the card's entered state.
        const refreshedSelect=card.querySelector('.shift-code');
        if(refreshedSelect&&[...refreshedSelect.options].some(option=>option.value===main))refreshedSelect.value=main;
        applyShiftDefaults(card,date,true);
        syncCardShiftDisplay(card);
        updateRosterCardState(card);
        syncCurrentFromUI();
        recalculate();
        requestAnimationFrame(()=>{if(card.isConnected)updateRosterCardState(card)});
      };
      // Browsers can fire both input and change for one selection. Defer the
      // full update until the picker has settled, so rebuilding its options
      // cannot cause a second handler to read an empty value.
      let normalShiftUpdatePending=false;
      const reconcileNormalCard=()=>{
        if(!card.isConnected)return;
        const code=card.querySelector('.shift-code')?.value||'';
        if(!code||code===OFFLINE_CODE||rosterControl(card,'.shift-type')?.value==='Off'){
          updateRosterCardState(card);
          return;
        }
        const isOvertime=rosterControl(card,'.shift-type')?.value==='Picked-up OT';
        card.dataset.entered='true';
        card.classList.remove('roster-unentered','shift-off');
        card.classList.toggle('roster-entered',!isOvertime);
        card.classList.toggle('roster-overtime',isOvertime);
        const start=rosterControl(card,'.start-time')?.value||'';
        const finish=rosterControl(card,'.finish-time')?.value||'';
        const time=card.querySelector('.shift-time');
        if(time)time.dataset.compactTime=start&&finish?`${start}–${finish}`:'';
        const hour=Number(start.split(':')[0]);
        card.classList.toggle('shift-morn',Number.isFinite(hour)&&hour<12);
        card.classList.toggle('shift-arvo',Number.isFinite(hour)&&hour>=12);
      };
      const scheduleNormalShiftUpdate=()=>{
        if(normalShiftUpdatePending)return;
        normalShiftUpdatePending=true;
        requestAnimationFrame(()=>{
          normalShiftUpdatePending=false;
          if(!card.isConnected)return;
          handleShiftCodeChange();
          requestAnimationFrame(reconcileNormalCard);
          setTimeout(reconcileNormalCard,120);
        });
      };
      shiftCodeSelect.oninput=scheduleNormalShiftUpdate;
      shiftCodeSelect.onchange=scheduleNormalShiftUpdate;
      const offlineShiftSelect=card.querySelector('.offline-shift-code');
      let lastSettledOfflineCode=offlineShiftSelect.value||'';
      const handleOfflineShiftChange=e=>{
        const code=e.target.value;
        const data=SHIFT_DATA[code];
        if(!data)return;
        card.dataset.effectiveShiftCode=code;
        card.dataset.offline='true';
        card.dataset.entered='true';
        // The home line remains the user's home line; workedRosterLine becomes
        // the selected shift's operational line so the existing allowance engine
        // can calculate the home-vs-worked-line allowance.
        const line=rosterControl(card,'.worked-line');
        if(line && data.line && data.line!=='LEAVE'){
          line.value=data.line;
          card.dataset.workedRosterLine=data.line;
        }
        // Offline selections use the selected operational shift as the source of truth.
        // Populate the actual rostered times explicitly before syncing/recalculating;
        // this avoids the offline selector path ever leaving Start/Finish blank.
        const offlineTimes=data.times?.[PayCalc.dayGroup(date.getDay())]||['',''];
        const start=rosterControl(card,'.start-time');
        const finish=rosterControl(card,'.finish-time');
        if(start)start.value=offlineTimes[0]||'';
        if(finish)finish.value=offlineTimes[1]||'';
        card.dataset.scheduledStart=offlineTimes[0]||'';
        card.dataset.scheduledFinish=offlineTimes[1]||'';
        applyShiftDefaults(card,date,true);
        syncCardShiftDisplay(card);
        updateRosterCardState(card);
        syncCurrentFromUI();
        recalculate();
        syncCardShiftDisplay(card);
      };
      const reconcileOfflineCard=()=>{
        if(!card.isConnected||!SHIFT_DATA[offlineShiftSelect.value])return;
        card.dataset.effectiveShiftCode=offlineShiftSelect.value;
        card.dataset.entered='true';
        const type=rosterControl(card,'.shift-type')?.value||'';
        const isOvertime=type==='Picked-up OT'||type==='Overtime';
        card.classList.remove('roster-unentered');
        card.classList.toggle('roster-entered',!isOvertime);
        card.classList.toggle('roster-overtime',isOvertime);
        updateRosterCardState(card);
        syncCardShiftDisplay(card);
        syncCurrentFromUI();
        recalculate();
      };
      settleOfflineShiftSelection=()=>{
        const code=offlineShiftSelect.value;
        if(!SHIFT_DATA[code])return;
        if(code!==lastSettledOfflineCode){
          handleOfflineShiftChange({target:offlineShiftSelect});
          lastSettledOfflineCode=code;
        }
        requestAnimationFrame(reconcileOfflineCard);
        setTimeout(reconcileOfflineCard,120);
      };
      offlineShiftSelect.oninput=settleOfflineShiftSelection;
      offlineShiftSelect.onchange=settleOfflineShiftSelection;
      offlineShiftSelect.onblur=settleOfflineShiftSelection;
      card.addEventListener('shift-details-closed',settleOfflineShiftSelection);
      card.querySelector('.worked-line').onchange=e=>{
        card.dataset.entered='true';
        card.dataset.workedRosterLine=e.target.value;
        card.dataset.offline=String(e.target.value!==current.settings.homeLine);
        refreshShiftOptions(card,date,'');
        applyShiftDefaults(card,date,true);
        updateRosterCardState(card);
        syncCurrentFromUI();
        recalculate();
      };
      card.querySelectorAll('.shift-type,.higher-duties,.acting-supervisor,.ph-benefit,.ph-ordinary-day,.offline-reason,.personal-leave-reason').forEach(el=>el.onchange=()=>{card.dataset.entered='true';updateRosterCardState(card);syncCurrentFromUI();recalculate()});
      card.querySelectorAll('.leave-hours,.annual-leave-hours,.leave-commencement-date,.ph-ordinary-hours,.shift-partner').forEach(el=>el.oninput=()=>{card.dataset.entered='true';updateRosterCardState(card);syncCurrentFromUI();recalculate()});
      const manualTime=()=>{
        const code=effectiveShiftCode(card);
        const data=SHIFT_DATA[code];
        const st=rosterControl(card,'.start-time')?.value||'--:--',fn=rosterControl(card,'.finish-time')?.value||'--:--';
        const {scheduledStart,scheduledFinish}=card.dataset;
        const tempRow={code,type:rosterControl(card,'.shift-type')?.value||'Rostered',start:st,finish:fn,scheduledStart,scheduledFinish};
        const variation=rosterVariation(tempRow,date);
        const bits=[];
        if(variation.early>0)bits.push(`${variation.early.toFixed(2)}h early OT`);
        if(variation.extension>0)bits.push(`${variation.extension.toFixed(2)}h extension OT`);
        if(variation.forced>0)bits.push(`${variation.forced.toFixed(2)}h forced OT`);
        const extra=bits.length?` • ${bits.join(' • ')}`:'';
        card.querySelector('.shift-time').textContent=data?`${data.name} • ${data.location?data.location+' • ':''}${st}–${fn}${extra}`:`${st}–${fn}`;
        card.dataset.entered='true';updateRosterCardState(card);syncCurrentFromUI();recalculate();
      };
      card.querySelector('.start-time').oninput=manualTime;
      card.querySelector('.finish-time').oninput=manualTime;
      const considerBookOff=()=>{
        const data=SHIFT_DATA[effectiveShiftCode(card)];
        if(data?.training||data?.admin){
          card.dataset.bookOffHours='0';
          card.dataset.bookOffLeaveType='';
          syncCurrentFromUI();recalculate();
        }
        openBookOffChoice(card,date);
      };
      card.querySelector('.start-time').onchange=considerBookOff;
      card.querySelector('.finish-time').onchange=considerBookOff;
      for(const [field,actual,key] of [
        ['.posted-start','.start-time','scheduledStart'],
        ['.posted-finish','.finish-time','scheduledFinish']
      ]){
        card.querySelector(field).onchange=event=>{
          const input=rosterControl(card,actual);
          const latest=event.target.value;
          if(!latest){event.target.value=card.dataset[key];return}
          if(input.value===card.dataset[key])input.value=latest;
          card.dataset[key]=latest;
          manualTime();
          considerBookOff();
        };
      }
      card.querySelector('.verified-training-km').oninput=()=>{syncCurrentFromUI();recalculate()};
      refreshShiftOptions(card,date,row.offlineShiftCode?OFFLINE_CODE:(row.code||''));
      applyShiftDefaults(card,date,false);updateRosterCardState(card);
      if(row.code&&!SHIFT_DATA[row.code]?.leaveType){
        const variation=rosterVariation(row,date);
        const bits=[];
        if(variation.early>0)bits.push(`${variation.early.toFixed(2)}h early OT`);
        if(variation.extension>0)bits.push(`${variation.extension.toFixed(2)}h extension OT`);
        if(variation.forced>0)bits.push(`${variation.forced.toFixed(2)}h forced OT`);
        if(bits.length)card.querySelector('.shift-time').textContent+=` • ${bits.join(' • ')}`;
      }
    });
    recalculate();
  }

  function syncCurrentFromUI(){
    if($('#periodEndDate')?.value){
      current.startDate=localISO(addRosterDays(parseDate($('#periodEndDate').value),-13));
      $('#startDate').value=current.startDate;
    }else current.startDate=$('#startDate').value;
    resolveAgreementSettings();
    current.days=$$('.day-card').map(card=>({
      code:effectiveShiftCode(card),
      offlineShiftCode:card.querySelector('.shift-code').value===OFFLINE_CODE?effectiveShiftCode(card):'',
      type:rosterControl(card,'.shift-type')?.value||'Off',
      hd:rosterControl(card,'.higher-duties')?.value==='yes',
      actingSupervisor:Boolean(rosterControl(card,'.acting-supervisor')?.checked),
      start:rosterControl(card,'.start-time')?.value||'',
      finish:rosterControl(card,'.finish-time')?.value||'',
      earlyStartHours:0,
      additionalHours:0,
      leaveHours:rosterControl(card,'.leave-hours')?.value===''?'':Number(rosterControl(card,'.leave-hours')?.value),
      annualLeaveHours:Number(rosterControl(card,'.annual-leave-hours')?.value)||0,
      leaveCommencementDate:rosterControl(card,'.leave-commencement-date')?.value||'',
      phOrdinaryDay:rosterControl(card,'.ph-ordinary-day')?.value||'',
      phOrdinaryHours:rosterControl(card,'.ph-ordinary-hours')?.value??'',
      phBenefit:rosterControl(card,'.ph-benefit')?.value||'lieu',
      workedRosterLine:rosterControl(card,'.worked-line')?.value||current.settings.homeLine,
      offline:(rosterControl(card,'.worked-line')?.value||current.settings.homeLine)!==current.settings.homeLine,
      offlineReason:rosterControl(card,'.offline-reason')?.value||'directed',
      partner:rosterControl(card,'.shift-partner')?.value.trim()||'',
      personalLeaveReason:rosterControl(card,'.personal-leave-reason')?.value||'illness',
      bookOffHours:Number(card.dataset.bookOffHours)||0,
      bookOffLeaveType:card.dataset.bookOffLeaveType||'',
      bookOffLeaveReason:card.dataset.bookOffLeaveReason||'illness',
      scheduledStart:card.dataset.scheduledStart||'',
      scheduledFinish:card.dataset.scheduledFinish||'',
      ...(SHIFT_DATA[effectiveShiftCode(card)]?.training&&rosterControl(card,'.verified-training-km')?.value!==''?
        {verifiedTrainingKm:rosterControl(card,'.verified-training-km').valueAsNumber}:{}),
      entered:card.dataset.entered==='true'
    }));
  }

  function openRosterDay(dayIndex){
    go('roster');
    requestAnimationFrame(()=>{
      const cards=$$('.day-card');
      const card=cards[dayIndex];
      if(!card)return;
      card.classList.add('open');
      const button=card.querySelector('.details-button');
      if(button)button.textContent='Close';
      card.scrollIntoView({behavior:'smooth',block:'center'});
      card.classList.add('audit-highlight');
      setTimeout(()=>card.classList.remove('audit-highlight'),1400);
    });
  }

  function renderAllowanceBreakdown(details=[],cycleStart=current.startDate){
    const list=$('#allowanceBreakdownList');
    if(!list)return;
    list.innerHTML='';
    if(!details.length){
      list.innerHTML='<div class="allowance-empty">No allowances or higher duties in this pay cycle.</div>';
      return;
    }

    const order=['Night allowance','Morning allowance','Afternoon allowance','Early/late shift allowance','Higher duties','Other line allowance'];
    const groups=details.reduce((out,item)=>{
      (out[item.type]??=[]).push(item);
      return out;
    },{});

    order.filter(type=>groups[type]?.length).forEach(type=>{
      const section=document.createElement('section');
      section.className='allowance-group';
      const total=groups[type].reduce((sum,item)=>sum+Number(item.amount||0),0);
      section.innerHTML=`<div class="allowance-group-head"><b>${type}</b><strong>${money(total)}</strong></div>`;

      groups[type].forEach(item=>{
        const date=parseDate(item.date);
        const row=document.createElement('button');
        row.type='button';
        row.className='allowance-audit-row';
        row.dataset.dayIndex=String(item.dayIndex);
        row.innerHTML=`<span>
          <b>${date.toLocaleDateString('en-AU',{weekday:'short',day:'numeric',month:'short'})}</b>
          <small>${item.code||'Shift'} • ${Number(item.hours||0).toFixed(1)} hrs${item.type==='Other line allowance'?` × ${money(item.travelPay)}`:''}</small>
        </span><strong>${money(item.amount)}</strong>`;
        if(cycleStart===current.startDate)row.onclick=()=>openRosterDay(item.dayIndex);else row.classList.add('read-only-audit');
        section.appendChild(row);
      });
      list.appendChild(section);
    });

    const total=details.reduce((sum,item)=>sum+Number(item.amount||0),0);
    const footer=document.createElement('div');
    footer.className='allowance-total';
    footer.innerHTML=`<span>Total allowances & higher duties</span><strong>${money(total)}</strong>`;
    list.appendChild(footer);
  }

  function renderReimbursementBreakdown(details=[],cycleStart=current.startDate){
    const list=$('#reimbursementBreakdownList');if(!list)return;list.innerHTML='';
    if(!details.length){list.innerHTML='<div class="allowance-empty">No mileage payments in this pay cycle.</div>';return}
    details.forEach(item=>{
      const date=parseDate(item.date),row=document.createElement('button');
      row.type='button';row.className='allowance-audit-row';row.dataset.dayIndex=String(item.dayIndex);
      row.innerHTML=`<span><b>${date.toLocaleDateString('en-AU',{weekday:'short',day:'numeric',month:'short'})}</b><small>${item.code||'Shift'} • ${Number(item.distance||0).toFixed(2)} km @ ${money(item.rate)}/km • ${esc(item.distanceMeta?.status||'Distance source unverified')} • Withholding unverified</small></span><strong>${money(item.amount)}</strong>`;
      if(cycleStart===current.startDate)row.onclick=()=>openRosterDay(item.dayIndex);else row.classList.add('read-only-audit');
      list.appendChild(row);
    });
  }

  function renderPayslipComparison(result,cycleStart){
    const panel=$('#payslipComparison'),select=$('#payslipEntitlement');
    const paid=$('#payslipAmount'),message=$('#payslipDiscrepancy');
    const items=[...result.allowanceDetails,...result.reimbursementDetails];
    panel.hidden=items.length===0;
    const signature=JSON.stringify([cycleStart,items.map(({date,code,type,amount})=>[date,code,type,amount])]);
    if(panel.dataset.comparison===signature)return;
    panel.dataset.comparison=signature;
    select.replaceChildren(new Option('Select a payment',''));
    items.forEach((item,index)=>select.add(new Option(item.date+' · '+item.code+' · '+item.type,String(index))));
    paid.value='';message.textContent='';
    const clauses={
      'Morning allowance':'5.1.1(c) and 5.1.2(a)',
      'Afternoon allowance':'5.1.1(a) and 5.1.2(a)',
      'Night allowance':'5.1.1(b) and 5.1.2(b)',
      'Early/late shift allowance':'5.1.3',
      'Supplementary training penalty':'4.3',
      'Training travel allowance':'5.2.5',
      'Training kilometre reimbursement':'5.2.5',
      'Other line allowance':'5.2.2',
      'Kilometre reimbursement':'5.2.2',
    };
    const compare=()=>{
      message.textContent='';
      if(select.value===''||paid.value===''||!paid.validity.valid)return;
      const item=items[Number(select.value)],actual=paid.valueAsNumber;
      if(!item||!Number.isFinite(actual)||Math.round(actual*100)>=Math.round(item.amount*100))return;
      const clause=clauses[item.type];
      message.textContent='Possible payroll discrepancy — '+item.date+' '+item.code+' '+item.type+'. Expected '+money(item.amount)+
        '; payslip '+money(actual)+(clause?'. Agreement clause '+clause:'')+'.';
    };
    select.onchange=()=>{paid.value='';compare()};
    paid.oninput=compare;
  }

  function renderLeaveAudit(result){
    const mileageLabel=$('#mileagePaygStatus');
    mileageLabel.textContent=result.reimbursements?'Mileage · PAYG '+result.mileagePayg.status:'Mileage';
    const panel=$('#leaveCalculationAudit');if(!panel)return;
    panel.innerHTML=(result.annualLeaveDetails||[]).map(item=>`<div>${esc(item.date)}: ${item.hours} hrs × ${money(item.baseRate)} base + ${item.hours} hrs × $${Number(item.loadingRate).toFixed(6)} loading = ${money(item.amount)}${item.capped?' (cap applied)':''}</div>`).join('')+`<div>Pre-tax packaging: ${money(result.deductions?.salaryPackaging)}; pre-tax super: ${money(result.deductions?.superPreTax)}; post-tax deductions: ${money(result.deductions?.postTax)}</div>`+(result.calculationWarnings||[]).map(message=>`<p>${esc(message)}</p>`).join('');
  }

  function renderPublicHolidayBreakdown(details=[]){
    const list=$('#publicHolidayBreakdownList');if(!list)return;list.innerHTML='';
    if(!details.length){list.innerHTML='<div class="allowance-empty">No public holiday entitlement in this pay cycle.</div>';return}
    details.forEach(item=>{const row=document.createElement('div');row.className='public-holiday-row';const d=parseDate(item.date);row.innerHTML=`<span><b>${item.name}</b><small>${d.toLocaleDateString('en-AU',{weekday:'short',day:'numeric',month:'short'})} • ${item.type}${item.rate!=null?` • ${item.hours} hrs × ${money(item.rate)}`:''}${item.leaveCredit?` • ${item.leaveCredit.toFixed(1)} hrs leave credited`:''}</small></span><strong>${money(item.amount)}</strong>`;list.appendChild(row)});
  }

  function recalculate(){
    syncCurrentFromUI();
    resolveAgreementSettings();
    latestResult=PayCalc.calculate(current);
    renderLeaveAudit(latestResult);
    renderPayslipComparison(latestResult,current.startDate);
    latestResult.dayTotals.forEach((row,i)=>{
      const card=$$('.day-card')[i];
      if(!card) return;
      card.querySelector('.day-pay').textContent=money(row.gross);
      card.classList.toggle('public-holiday-day',!!row.holidayName);
      let badge=card.querySelector('.public-holiday-badge');
      if(row.holidayName){if(!badge){badge=document.createElement('span');badge.className='public-holiday-badge';card.querySelector('.day-head>div').appendChild(badge)}badge.textContent=row.holidayName}else if(badge)badge.remove();
      if(row.start&&row.finish&&SHIFT_DATA[current.days[i].code]){
        const d=SHIFT_DATA[current.days[i].code];
        const date=parseDate(current.startDate);
        date.setDate(date.getDate()+i);
        const variation=rosterVariation(current.days[i],date);
        const earlyText=variation.early?` • ${variation.early.toFixed(2)}h early OT`:'';
        const addText=variation.extension?` • ${variation.extension.toFixed(2)}h extension OT`:'';
        const forcedText=variation.forced?` • ${variation.forced.toFixed(2)}h forced OT`:'';
        card.querySelector('.shift-time').textContent=d.leaveType
          ? `${d.name} • ${row.hours.toFixed(1)} paid hours`
          : `${d.name} • ${row.start}–${row.finish}${earlyText}${addText}${forcedText}`;
      }
    });
    $('#easterLeavePay').textContent=money(latestResult.breakdown.easterLeavePay);$('#workedPay').textContent=money(latestResult.breakdown.workedPay);$('#publicHolidayPay').textContent=money(latestResult.breakdown.publicHolidayPay);renderPublicHolidayBreakdown(latestResult.publicHolidayDetails);$('#annualLeavePay').textContent=money(latestResult.breakdown.annualLeavePay);$('#sickLeavePay').textContent=money(latestResult.breakdown.sickLeavePay);$('#lslPay').textContent=money(latestResult.breakdown.lslPay);$('#lwopPay').textContent=money(latestResult.breakdown.lwopPay);$('#extrasPay').textContent=money(latestResult.breakdown.extrasPay);renderAllowanceBreakdown(latestResult.allowanceDetails);$('#reimbursementsPay').textContent=money(latestResult.reimbursements);renderReimbursementBreakdown(latestResult.reimbursementDetails);$('#additionalHoursPay').textContent=money(latestResult.breakdown.additionalHoursPay);$('#gross').textContent=money(latestResult.gross);
    $('#taxable').textContent=money(latestResult.taxable);
    $('#tax').textContent=money(latestResult.tax);
    $('#hours').textContent=latestResult.hours.toFixed(1);
    $('#net').textContent=money(latestResult.net);
    $('#netHourly').textContent=money(latestResult.netHourly);
    $('#rosterGross').textContent=money(latestResult.gross);
    $('#rosterTax').textContent=money(latestResult.tax);
    $('#rosterNet').textContent=money(latestResult.net);
    $('#rosterHours').textContent=latestResult.hours.toFixed(1);
    updateRosterSaveButton();
    const currentPayday=paydayFor(current.startDate).toLocaleDateString('en-AU',{day:'numeric',month:'short',year:'numeric'});
    if($('#homePayday'))$('#homePayday').textContent=currentPayday;
    renderHomeDashboard();
    if($('#pay')?.classList.contains('active'))renderPayScreen();
  }

  function updateRosterSaveButton(){
    const button=$('#rosterSaveCycle');
    if(!button)return;
    const id=`cycle-${current.startDate}`;
    const exists=AppStorage.loadCycles().some(c=>c.id===id);
    button.textContent=exists?'Update Pay Cycle':'Save Pay Cycle';
  }

  // Deduction changes take effect from the open fortnight; never rewrite earlier pays.
  const deductionKeys=['lease','gesb','postTax','extraTax','paygScale','mileagePayg'];
  const paySummary=result=>({gross:result.gross,taxable:result.taxable,tax:result.tax,hours:result.hours,net:result.net,reimbursements:result.reimbursements,netHourly:result.netHourly});
  function updateSavedDeductionSettings(cycles,startDate,before,after,calculate,now){
    const selected=cycles.find(c=>c.startDate===startDate);
    const baseline=selected?normaliseSettings(selected.settings):normaliseSettings(before);
    const changes=Object.fromEntries(deductionKeys.filter(k=>baseline[k]!==after[k]).map(k=>[k,after[k]]));
    const selectedChanges={...changes};
    if(baseline.mileagePriorKm!==after.mileagePriorKm)selectedChanges.mileagePriorKm=after.mileagePriorKm;
    return cycles.map(c=>{
      if(c.startDate<startDate)return c;
      const patch=c.startDate===startDate?selectedChanges:changes;
      if(c.startDate!==startDate&&!Object.keys(patch).length)return c;
      const settings={...c.settings,...patch};
      const result=calculate({...c,settings:{...settings,...normaliseSettings(settings)}});
      return {...c,settings,summary:{...c.summary,...paySummary(result)},updatedAt:now};
    });
  }
  function saveSettings(){
    const before=settingsFormBaseline||normaliseSettings(current.settings);
    readSettingsFromForm();
    const cycles=AppStorage.loadCycles();
    const updated=updateSavedDeductionSettings(cycles,current.startDate,before,current.settings,PayCalc.calculate,new Date().toISOString());
    AppStorage.saveCycles(updated);
    AppStorage.saveCurrent(current);
    otRecommendationCache.clear();
    loadSettingsIntoForm();
    renderHomeDashboard();
    toast('Settings saved; affected pays updated');
  }

  function saveCurrent(){
    syncCurrentFromUI();
    AppStorage.saveCurrent(current);
    toast('Current roster saved');
  }

  function saveCycle(){
    recalculate();
    saveCurrent();
    const cycles=AppStorage.loadCycles();
    const id=`cycle-${current.startDate}`;
    const index=cycles.findIndex(c=>c.id===id);
    const previous=index>=0?cycles[index]:{};
    const record={
      ...JSON.parse(JSON.stringify(current)),
      id,
      summary:{gross:latestResult.gross,taxable:latestResult.taxable,tax:latestResult.tax,hours:latestResult.hours,net:latestResult.net,reimbursements:latestResult.reimbursements,netHourly:latestResult.netHourly},
      status:previous.status||'current',
      actualDeposit:previous.actualDeposit??'',
      notes:previous.notes||'',
      updatedAt:new Date().toISOString()
    };
    if(index>=0) cycles[index]=record; else cycles.push(record);
    AppStorage.saveCycles(cycles);
    toast(index>=0?'Pay cycle updated':'Pay cycle saved');
    renderHomeDashboard();
  }

  function startNextFortnight(){
    const proceed=confirm('Save this pay cycle before starting the next fortnight?');
    if(!proceed)return;
    saveCycle();
    const next=parseDate(current.startDate);next.setDate(next.getDate()+14);
    current={startDate:localISO(next),settings:{...current.settings},days:Array.from({length:14},emptyDay)};
    AppStorage.saveCurrent(current);
    buildRoster();
    loadSettingsIntoForm();
    go('roster');
    toast('Next fortnight started');
  }

  function renderSaved(){
    const list=$('#savedList');
    const filter=$('#savedFilter')?.value||'all';
    const allCycles=AppStorage.loadCycles().sort((a,b)=>b.startDate.localeCompare(a.startDate));
    const cycles=allCycles.filter(c=>{
      const status=smartStatus(c);
      const hasActual=c.actualDeposit!==''&&c.actualDeposit!=null;
      if(filter==='needs-actual')return !hasActual&&(status==='awaiting'||status==='past');
      if(filter==='paid')return status==='paid';
      if(filter==='current')return status==='current'||status==='awaiting';
      if(filter==='future')return status==='future';
      if(filter==='past')return status==='past';
      return true;
    });
    $('#savedIndex').hidden=false;$('#savedDetail').hidden=true;activeCycleId=null;
    if(!cycles.length){list.innerHTML=`<div class="empty-state">${allCycles.length?'No saved pays match this filter.':'No saved pay cycles yet.'}</div>`;return}
    list.innerHTML='';
    cycles.forEach(c=>{
      const actual=c.actualDeposit!==''&&c.actualDeposit!=null?Number(c.actualDeposit):null;
      const diff=actual==null?null:actual-c.summary.net;
      const status=smartStatus(c);
      const payday=paydayFor(c.startDate);
      const card=document.createElement('div');card.className='saved-card compact-saved';
      card.innerHTML=`<button type="button" class="saved-card-toggle">
        <span class="saved-card-title">
          <span class="status-pill ${status}">${statusLabel(status)}</span>
          <b>${peLabel(c.startDate)}</b><small class="cycle-range-sub">${cycleDateRange(c.startDate)}</small>
        </span>
        <strong>${money(c.summary.net)}</strong>
      </button>
      <div class="saved-card-collapse">
        <small>Expected payday ${payday.toLocaleDateString('en-AU',{day:'numeric',month:'short',year:'numeric'})}</small>
        <small>Updated ${new Date(c.updatedAt).toLocaleString('en-AU')}</small>
        <div class="saved-meta">
          <div><span>Gross</span><b>${money(c.summary.gross)}</b></div>
          <div><span>Hours</span><b>${c.summary.hours.toFixed(1)}</b></div>
          <div><span>Actual deposit</span><b>${actual==null?'Not entered':money(actual)}</b></div>
          <div><span>Difference</span><b class="${diff==null?'difference-neutral':diff>0?'difference-positive':diff<0?'difference-negative':'difference-neutral'}">${diff==null?'Not available':money(diff)}</b></div>
        </div>
        <div class="quick-actual-entry">
          <label>Actual deposit
            <input class="quick-actual-input" type="number" step="0.01" inputmode="decimal" placeholder="${actual==null?'Enter amount':actual}">
          </label>
          <div class="quick-actual-buttons">
            <button class="save-quick-actual" type="button">${actual==null?'Save actual':'Update actual'}</button>
            ${actual==null?'':'<button class="clear-quick-actual" type="button">Clear</button>'}
          </div>
        </div>
        <div class="saved-actions"><button class="open-saved">View details</button><button class="delete-saved">Delete</button></div>
      </div>`;
      card.querySelector('.saved-card-toggle').onclick=()=>card.classList.toggle('open');
      const quickInput=card.querySelector('.quick-actual-input');
      if(actual!=null)quickInput.value=actual;
      card.querySelector('.save-quick-actual').onclick=()=>{
        const value=quickInput.value.trim();
        if(value===''){toast('Enter the actual deposit');quickInput.focus();return}
        const saved=AppStorage.loadCycles();
        const savedIndex=saved.findIndex(x=>x.id===c.id);
        if(savedIndex<0)return;
        saved[savedIndex].actualDeposit=value;
        saved[savedIndex].updatedAt=new Date().toISOString();
        AppStorage.saveCycles(saved);
        renderSaved();
        renderHomeDashboard();
        toast('Actual deposit saved');
      };
      const clearQuick=card.querySelector('.clear-quick-actual');
      if(clearQuick)clearQuick.onclick=()=>{
        if(!confirm('Clear the actual deposit for this pay?'))return;
        const saved=AppStorage.loadCycles();
        const savedIndex=saved.findIndex(x=>x.id===c.id);
        if(savedIndex<0)return;
        saved[savedIndex].actualDeposit='';
        saved[savedIndex].updatedAt=new Date().toISOString();
        AppStorage.saveCycles(saved);
        renderSaved();
        renderHomeDashboard();
        toast('Actual deposit cleared');
      };
      card.querySelector('.open-saved').onclick=()=>openSaved(c.id);
      card.querySelector('.delete-saved').onclick=()=>{if(confirm('Delete this saved pay cycle?')){AppStorage.saveCycles(AppStorage.loadCycles().filter(x=>x.id!==c.id));renderSaved();renderHomeDashboard();toast('Deleted')}};
      list.appendChild(card);
    });
  }

  const smartStatus=c=>{
    const today=new Date();today.setHours(0,0,0,0);
    const start=parseDate(c.startDate),end=new Date(start);end.setDate(start.getDate()+13);
    const payday=paydayFor(c.startDate);payday.setHours(0,0,0,0);
    const hasActual=c.actualDeposit!==''&&c.actualDeposit!=null;
    if(today<start)return'future';
    if(today<=end)return'current';
    if(hasActual)return'paid';
    if(today<payday)return'awaiting';
    return'past';
  };
  const statusLabel=s=>s==='paid'?'Paid':s==='awaiting'?'Awaiting payday':s==='future'?'Future cycle':s==='past'?'Archived':'Current cycle';


  function renderFinancialYearSummary(referenceCycle){
    const ref=referenceCycle?.startDate?parseDate(referenceCycle.startDate):new Date();
    const fy=financialYearFor(ref);
    const allFyCycles=AppStorage.loadCycles().filter(c=>cycleInFinancialYear(c,fy.startYear));
    const cycles=allFyCycles.filter(c=>smartStatus(c)!=='future');
    const futureCount=allFyCycles.length-cycles.length;
    const totals=cycles.reduce((sum,c)=>{
      const s=c.summary||{},status=smartStatus(c);
      const hasActual=c.actualDeposit!==''&&c.actualDeposit!=null&&status!=='future';
      const actual=hasActual?Number(c.actualDeposit)||0:null;
      sum.gross+=Number(s.gross)||0;sum.tax+=Number(s.tax)||0;sum.hours+=Number(s.hours)||0;
      sum.net+=hasActual?actual:Number(s.net)||0;
      if(hasActual){sum.actualCount+=1;sum.difference+=actual-(Number(s.net)||0)}
      return sum;
    },{gross:0,tax:0,hours:0,net:0,actualCount:0,difference:0});
    $('#homeFyLabel').textContent=`${fy.label} financial year`;
    $('#homeCycleCount').textContent=futureCount?`${cycles.length} ${cycles.length===1?'pay':'pays'} • ${futureCount} future`:`${cycles.length} ${cycles.length===1?'pay':'pays'}`;
    $('#homeFyGross').textContent=money(totals.gross);$('#homeFyNet').textContent=money(totals.net);$('#homeFyTax').textContent=money(totals.tax);
    $('#homeFyHours').textContent=totals.hours.toFixed(1);$('#homeFyAvgNet').textContent=money(cycles.length?totals.net/cycles.length:0);
    $('#homeFyAvgHours').textContent=(cycles.length?totals.hours/cycles.length:0).toFixed(1);$('#homeFyActualCount').textContent=String(totals.actualCount);
    const diff=$('#homeFyDifference');diff.textContent=money(totals.difference);diff.className=totals.difference>0?'difference-positive':totals.difference<0?'difference-negative':'difference-neutral';
    const latestActual=allFyCycles.filter(c=>c.actualDeposit!==''&&c.actualDeposit!=null&&smartStatus(c)!=='future').sort((a,b)=>b.startDate.localeCompare(a.startDate))[0];
    const row=$('#homeLastActual');
    if(latestActual){
      const actual=Number(latestActual.actualDeposit)||0,difference=actual-(Number(latestActual.summary?.net)||0);
      row.hidden=false;$('#homeLastActualAmount').textContent=money(actual);
      const d=$('#homeLastActualDifference');d.textContent=money(difference);d.className=difference>0?'difference-positive':difference<0?'difference-negative':'difference-neutral';
    }else row.hidden=true;
    const next=upcomingPayCycle();$('#homePayday').textContent=next?paydayFor(next.startDate).toLocaleDateString('en-AU',{day:'numeric',month:'short',year:'numeric'}):'—';
  }

  function renderPayResult(cycle){
    if(!cycle)return;
    const result=cycleResult(cycle),status=smartStatus(cycle);
    $('#payStatusLabel').textContent=statusLabel(status);$('#payRange').innerHTML=`${peLabel(cycle.startDate)}<small class="cycle-range-sub">${cycleDateRange(cycle.startDate)}</small>`;
    $('#payPayday').textContent=`Payday ${paydayFor(cycle.startDate).toLocaleDateString('en-AU',{day:'numeric',month:'short',year:'numeric'})}`;
    $('#workedPay').textContent=money(result.breakdown.workedPay);$('#publicHolidayPay').textContent=money(result.breakdown.publicHolidayPay);
    renderLeaveAudit(result);renderPayslipComparison(result,cycle.startDate);renderPublicHolidayBreakdown(result.publicHolidayDetails);$('#annualLeavePay').textContent=money(result.breakdown.annualLeavePay);
    $('#sickLeavePay').textContent=money(result.breakdown.sickLeavePay);$('#lslPay').textContent=money(result.breakdown.lslPay);
    $('#easterLeavePay').textContent=money(result.breakdown.easterLeavePay);
    $('#lwopPay').textContent=money(result.breakdown.lwopPay);$('#extrasPay').textContent=money(result.breakdown.extrasPay);
    renderAllowanceBreakdown(result.allowanceDetails,cycle.startDate);$('#reimbursementsPay').textContent=money(result.reimbursements);renderReimbursementBreakdown(result.reimbursementDetails,cycle.startDate);$('#additionalHoursPay').textContent=money(result.breakdown.additionalHoursPay);
    $('#gross').textContent=money(result.gross);$('#taxable').textContent=money(result.taxable);$('#tax').textContent=money(result.tax);
    $('#hours').textContent=result.hours.toFixed(1);$('#net').textContent=money(result.net);$('#netHourly').textContent=money(result.netHourly);
    renderFinancialYearSummary(cycle);
    const upcoming=upcomingPayCycle();$('#backToUpcomingPay').hidden=!upcoming||cycle.startDate===upcoming.startDate;
  }

  function makePayCard(c){
    const actual=c.actualDeposit!==''&&c.actualDeposit!=null?Number(c.actualDeposit):null,s=c.summary||{},status=smartStatus(c);
    const diff=actual==null?null:actual-(Number(s.net)||0),payday=paydayFor(c.startDate);
    const card=document.createElement('div');card.className='saved-card compact-saved';
    card.innerHTML=`<button type="button" class="saved-card-toggle"><span class="saved-card-title"><span class="status-pill ${status}">${statusLabel(status)}</span><b>${peLabel(c.startDate)}</b><small class="cycle-range-sub">${cycleDateRange(c.startDate)}</small></span><strong>${money(s.net)}</strong></button>
      <div class="saved-card-collapse"><small>Expected payday ${payday.toLocaleDateString('en-AU',{day:'numeric',month:'short',year:'numeric'})}</small>
      <div class="saved-meta"><div><span>Gross</span><b>${money(s.gross)}</b></div><div><span>Hours</span><b>${Number(s.hours||0).toFixed(1)}</b></div>
      <div><span>Actual deposit</span><b>${actual==null?'Not entered':money(actual)}</b></div><div><span>Difference</span><b class="${diff==null?'difference-neutral':diff>0?'difference-positive':diff<0?'difference-negative':'difference-neutral'}">${diff==null?'Not available':money(diff)}</b></div></div>
      <div class="quick-actual-entry"><label>Actual deposit<input class="quick-actual-input" type="number" step="0.01" inputmode="decimal" placeholder="${actual==null?'Enter amount':actual}" value="${actual==null?'':actual}"></label>
      <div class="quick-actual-buttons"><button class="save-quick-actual" type="button">${actual==null?'Save actual':'Update actual'}</button>${actual==null?'':'<button class="clear-quick-actual" type="button">Clear</button>'}</div></div>
      <div class="saved-actions"><button class="view-pay" type="button">View pay</button><button class="open-pay-roster" type="button">Open roster</button>${c.id==='current-unsaved'?'':'<button class="delete-saved" type="button">Delete</button>'}</div></div>`;
    card.querySelector('.saved-card-toggle').onclick=()=>card.classList.toggle('open');
    card.querySelector('.view-pay').onclick=()=>{selectedPayCycleId=c.id;renderPayResult(c);window.scrollTo({top:0,behavior:'smooth'})};
    card.querySelector('.open-pay-roster').onclick=()=>{loadCycleIntoRoster(c);go('roster');toast('Pay cycle opened in roster')};
    card.querySelector('.save-quick-actual').onclick=()=>{if(c.id==='current-unsaved'){toast('Save this pay cycle first');return}const input=card.querySelector('.quick-actual-input'),value=input.value.trim();if(value===''){toast('Enter the actual deposit');input.focus();return}const saved=AppStorage.loadCycles(),i=saved.findIndex(x=>x.id===c.id);if(i<0)return;saved[i].actualDeposit=value;saved[i].updatedAt=new Date().toISOString();AppStorage.saveCycles(saved);renderPayScreen();renderHomeDashboard();toast('Actual deposit saved')};
    const clear=card.querySelector('.clear-quick-actual');if(clear)clear.onclick=()=>{if(!confirm('Clear the actual deposit for this pay?'))return;const saved=AppStorage.loadCycles(),i=saved.findIndex(x=>x.id===c.id);if(i<0)return;saved[i].actualDeposit='';saved[i].updatedAt=new Date().toISOString();AppStorage.saveCycles(saved);renderPayScreen();renderHomeDashboard();toast('Actual deposit cleared')};
    const del=card.querySelector('.delete-saved');if(del)del.onclick=()=>{if(!confirm('Delete this saved pay cycle?'))return;AppStorage.saveCycles(AppStorage.loadCycles().filter(x=>x.id!==c.id));if(selectedPayCycleId===c.id)selectedPayCycleId=null;renderPayScreen();renderHomeDashboard();toast('Deleted')};
    return card;
  }

  function addPayGroup(wrap,title,cycles){
    if(!cycles.length)return;
    const section=document.createElement('section');section.className='pay-history-section';section.innerHTML=`<h3>${title}</h3>`;
    cycles.forEach(c=>section.appendChild(makePayCard(c)));wrap.appendChild(section);
  }

  function renderPayCycleList(){
    const wrap=$('#payCycleList');if(!wrap)return;wrap.innerHTML='';
    const cycles=availableCycles().sort((a,b)=>a.startDate.localeCompare(b.startDate));
    addPayGroup(wrap,'Awaiting Pay',cycles.filter(c=>smartStatus(c)==='awaiting'));
    addPayGroup(wrap,'Current Cycle',cycles.filter(c=>smartStatus(c)==='current'));
    addPayGroup(wrap,'Future Cycles',cycles.filter(c=>smartStatus(c)==='future'));
    const history=cycles.filter(c=>['paid','past'].includes(smartStatus(c))).sort((a,b)=>b.startDate.localeCompare(a.startDate));
    const byFy={};history.forEach(c=>{const fy=financialYearFor(parseDate(c.startDate)).label;(byFy[fy]??=[]).push(c)});
    Object.entries(byFy).sort((a,b)=>b[0].localeCompare(a[0])).forEach(([fy,items])=>addPayGroup(wrap,`Pay History · ${fy}`,items));
    if(!wrap.children.length)wrap.innerHTML='<div class="empty-state">No pay cycles saved yet.</div>';
  }

  function renderPayScreen(){
    const cycles=availableCycles();
    let selected=selectedPayCycleId?cycles.find(c=>c.id===selectedPayCycleId):null;
    if(!selected)selected=upcomingPayCycle();
    if(selected){selectedPayCycleId=selected.id;renderPayResult(selected)}
    renderPayCycleList();
  }

  function openSaved(id){
    const c=AppStorage.loadCycles().find(x=>x.id===id);if(!c)return;
    activeCycleId=id;$('#savedIndex').hidden=true;$('#savedDetail').hidden=false;
    $('#detailTitle').innerHTML=`${peLabel(c.startDate)}<small class="cycle-range-sub">${cycleDateRange(c.startDate)}</small>`;
    $('#detailEstimate').textContent=money(c.summary.net);
    $('#detailEstimated').textContent=money(c.summary.net);
    const actual=c.actualDeposit!==''&&c.actualDeposit!=null?Number(c.actualDeposit):null;
    $('#detailActual').textContent=actual==null?'Not entered':money(actual);
    $('#detailActualInput').value=actual==null?'':actual;
    const detailDifference=$('#detailDifference');
    const detailDiff=actual==null?null:actual-c.summary.net;
    detailDifference.textContent=detailDiff==null?'Not available':money(detailDiff);
    detailDifference.className=detailDiff==null?'difference-neutral':detailDiff>0?'difference-positive':detailDiff<0?'difference-negative':'difference-neutral';
    $('#detailStatus').value=c.status||'current';
    $('#detailNotes').value=c.notes||'';
    const computedStatus=smartStatus(c);const pill=$('#detailStatusPill');pill.textContent=statusLabel(computedStatus);pill.className=`status-pill ${computedStatus}`;
  }

  function saveSavedDetails(){
    const cycles=AppStorage.loadCycles();const index=cycles.findIndex(c=>c.id===activeCycleId);if(index<0)return;
    cycles[index].status=$('#detailStatus').value;
    cycles[index].actualDeposit=$('#detailActualInput').value;
    cycles[index].notes=$('#detailNotes').value;
    cycles[index].updatedAt=new Date().toISOString();
    AppStorage.saveCycles(cycles);openSaved(activeCycleId);renderHomeDashboard();toast('Saved details');
  }

  function editSavedCycle(){
    const c=AppStorage.loadCycles().find(x=>x.id===activeCycleId);if(!c)return;
    loadCycleIntoRoster(c);go('roster');toast('Saved cycle opened');
  }

  function exportBackup(){
    saveCurrent();
    const payload={
      app:'PTA ShiftMate',
      version:'3.1.21',
      exportedAt:new Date().toISOString(),
      current:AppStorage.loadCurrent(),
      cycles:AppStorage.loadCycles()
    };
    const blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'});
    const url=URL.createObjectURL(blob);
    const link=document.createElement('a');
    link.href=url;
    link.download=`PTA-ShiftMate-backup-${localISO(new Date())}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
    toast('Backup exported');
  }

  async function importBackup(file){
    if(!file)return;
    try{
      const payload=JSON.parse(await file.text());
      if(!payload||typeof payload!=='object'||!payload.current||!Array.isArray(payload.cycles)){
        throw new Error('Invalid backup');
      }
      if(!confirm(`Restore this backup with ${payload.cycles.length} saved pay cycles? Current app data will be replaced.`))return;
      AppStorage.saveCurrent(payload.current);
      AppStorage.saveCycles(payload.cycles);
      toast('Backup restored');
      setTimeout(()=>location.reload(),500);
    }catch(error){
      alert('This file is not a valid PTA ShiftMate backup.');
    }finally{
      $('#importBackup').value='';
    }
  }

  function updateAgreementSettingsUI(){
    current.settings.rateSource='agreement';
    current.settings.classificationOverride=true;
    const agreement=resolveAgreementSettings();
    if($('#agreementRateSummary'))$('#agreementRateSummary').textContent=`${agreement.classificationLabel}: ${money(agreement.weeklyRate)} per week / ${money(agreement.baseRate)} per hour • wage table effective ${agreement.wageEffective}.`;
    if($('#baseRate'))$('#baseRate').value=agreement.baseRate;
  }

  function populateRosterLineControl(){
    const el=$('#rosterLineNumber');if(!el)return;
    const profile=currentProjectionProfile();
    if(!profile){el.innerHTML='<option value="">Unavailable</option>';el.disabled=true;return}
    el.disabled=false;
    const configured=Number(current.settings.rosterLineNumber)||0;
    const line=configured?(projectionCurrentLineToday()||configured):0;
    el.innerHTML=`<option value="" ${line?'':'selected'}>Select roster line…</option>`+Array.from({length:profile.lineCount},(_,i)=>`<option value="${i+1}" ${i+1===line?'selected':''}>Line ${i+1}</option>`).join('');
  }
  function loadSettingsIntoForm(){
    settingsFormBaseline=normaliseSettings(current.settings);
    if($('#deductionEffectiveCycle'))$('#deductionEffectiveCycle').textContent='Deduction changes apply from '+peLabel(current.startDate)+' onwards. Earlier pays are unchanged.';
    Object.keys(defaults).forEach(k=>{
      const el=$('#'+k);if(!el||k==='rosterLineNumber')return;
      if(el.type==='checkbox')el.checked=Boolean(current.settings[k]);else el.value=current.settings[k];
    });
    updateAgreementSettingsUI();populateRosterLineControl();
  }

  function readSettingsFromForm(){
    Object.keys(defaults).forEach(k=>{
      const el=$('#'+k);if(!el||k==='rosterLineNumber')return;
      if(el.type==='checkbox')current.settings[k]=el.checked;
      else if(stringSettings.has(k))current.settings[k]=el.value.trim();
      else current.settings[k]=Number(el.value)||0;
    });
    updateAgreementSettingsUI();populateRosterLineControl();recalculate();
  }



  // Shift Swap documentation — generates the official PTA form without altering roster data.
  let swapMode='single';
  const swapState={requestDates:[],partnerDates:[]};
  const swapDateValue=id=>{const v=$(id)?.value;return v?parseDate(v):null};
  const swapFmtDate=d=>d?`${String(d.getDate()).padStart(2,'0')}/${String(d.getMonth()+1).padStart(2,'0')}/${d.getFullYear()}`:'';
  const swapFmtPE=d=>d?`PE${String(d.getDate()).padStart(2,'0')}${String(d.getMonth()+1).padStart(2,'0')}${d.getFullYear()}`:'';
  const swapRosterRow=date=>date?rosterTimeline().get(localISO(date))?.row:null;
  const swapEffectiveCode=row=>row?.offlineShiftCode||row?.code||'';
  const swapTimes=(date,code)=>{const data=SHIFT_DATA[code],t=data?.times?.[date?PayCalc.dayGroup(date.getDay()):0]||['',''];return t};
  const swapCodesForDate=(date,line='',selected='')=>{
    const group=date?PayCalc.dayGroup(date.getDay()):null;
    return Object.keys(SHIFT_DATA).filter(code=>{
      const data=SHIFT_DATA[code]; if(!data||data.leaveType)return false;
      if(line&&!allowsGenericStandby(code,line,selected)&&data.line!==line)return false;
      if(!group)return true;
      const t=data.times?.[group]||['','']; return Boolean(t[0]&&t[1]);
    }).sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));
  };
  const populateSwapShift=(select,date,line,preferred='')=>{
    if(!select)return;
    const rosterCode=swapEffectiveCode(swapRosterRow(date));
    const codes=swapCodesForDate(date,line,preferred||rosterCode);
    select.innerHTML=codes.map(code=>`<option value="${code}">${shiftOptionLabel(code)}</option>`).join('');
    const wanted=preferred&&codes.includes(preferred)?preferred:(rosterCode&&codes.includes(rosterCode)?rosterCode:(codes[0]||''));
    select.value=wanted;
    return wanted;
  };
  const fillSwapSide=(side,date)=>{
    const prefix=side==='request'?'swapRequest':'swapPartner';
    const row=side==='request'?swapRosterRow(date):null;
    const code=populateSwapShift($(`#${prefix}Shift`),date,side==='request'?current.settings.homeLine:'',$(`#${prefix}Shift`)?.value||'');
    const times=swapTimes(date,code);
    if($(`#${prefix}Start`))$(`#${prefix}Start`).value=times[0]||'';
    if($(`#${prefix}Finish`))$(`#${prefix}Finish`).value=times[1]||'';
    if(row&&side==='request'){
      const effective=swapEffectiveCode(row);
      if(effective)populateSwapShift($(`#${prefix}Shift`),date,current.settings.homeLine,effective);
      const t=swapTimes(date,effective);
      if($(`#${prefix}Start`))$(`#${prefix}Start`).value=row.start||t[0]||'';
      if($(`#${prefix}Finish`))$(`#${prefix}Finish`).value=row.finish||t[1]||'';
    }
  };
  const syncSwapTimes=()=>{
    const rd=swapDateValue('#swapRequestDate'),pd=swapDateValue('#swapPartnerDate');
    if(swapMode==='roster')return;
    if(rd)fillSwapSide('request',rd); if(pd)fillSwapSide('partner',pd);
  };
  function renderSwapCalendar(selectedKey=''){
    const wrap=$('#swapCalendar');if(!wrap)return;
    const entries=rosterTimeline(),today=startOfRosterDay(new Date()),focus=selectedKey?parseDate(selectedKey):calendarCursor;
    const first=new Date(focus.getFullYear(),focus.getMonth()-1,1),last=new Date(focus.getFullYear(),focus.getMonth()+2,0);
    wrap.innerHTML='';
    for(let monthDate=new Date(first);monthDate<=last;monthDate=new Date(monthDate.getFullYear(),monthDate.getMonth()+1,1)){
      const year=monthDate.getFullYear(),month=monthDate.getMonth(),section=document.createElement('section');section.className='calendar-month-block';
      const header=document.createElement('h3');header.className='calendar-scroll-month';header.textContent=monthDate.toLocaleDateString('en-AU',{month:'short',year:'numeric'});section.appendChild(header);
      const weekdays=document.createElement('div');weekdays.className='calendar-weekdays';weekdays.innerHTML='<span>Sun</span><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span>';section.appendChild(weekdays);
      const grid=document.createElement('div');grid.className='calendar-grid';
      for(let i=0;i<monthDate.getDay();i++){const blank=document.createElement('div');blank.className='calendar-day blank';grid.appendChild(blank)}
      const days=new Date(year,month+1,0).getDate();
      for(let day=1;day<=days;day++){
        const date=new Date(year,month,day),key=localISO(date),entry=entries.get(key),row=entry?.row,period=actualShiftPeriod(entry,date),label=rosterDisplayCode(entry)||'';
        const periodClass=period==='Morn'||period==='Morning'?'shift-morn':period==='Arvo'?'shift-arvo':'shift-off';
        const b=document.createElement('button');b.type='button';b.dataset.key=key;b.className=`calendar-day actual ${periodClass} ${key===localISO(today)?'today':''} ${key===selectedKey?'selected':''}`;
        b.innerHTML=`${key===localISO(today)?'<span class="today-marker">TODAY</span>':''}<span class="calendar-date">${day}</span><strong>${label}</strong>`;
        b.onclick=()=>selectSwapDate(date);grid.appendChild(b);
      }
      section.appendChild(grid);wrap.appendChild(section);
    }
    // When the swap sheet opens (or a date is selected), keep the selected/today date in view.
    const focusKey=selectedKey||localISO(today);
    const focusButton=wrap.querySelector(`[data-key="${focusKey}"]`);
    if(focusButton){
      requestAnimationFrame(()=>focusButton.scrollIntoView({block:'center',inline:'nearest',behavior:'auto'}));
    }
  }
  function selectSwapDate(date){
    const key=localISO(date);calendarCursor=new Date(date.getFullYear(),date.getMonth(),1);renderSwapCalendar(key);
    if($('#swapRequestDate'))$('#swapRequestDate').value=key;
    if($('#swapPartnerDate'))$('#swapPartnerDate').value=key;
    fillSwapSide('request',date);fillSwapSide('partner',date);syncSwapMode();
  }
  const swapEntryCard=(index,date)=>`<div class="swap-entry-card" data-swap-index="${index}"><div class="swap-entry-head"><strong>Swap ${index+1}</strong><button type="button" class="ghost swap-remove-date" data-swap-index="${index}">Remove</button></div><label>Swap date<input class="swap-entry-date" data-swap-side="request" data-swap-index="${index}" type="date" value="${localISO(date)}"></label><div class="swap-entry-columns"><div><span class="eyebrow">Your shift</span><select class="swap-entry-shift" data-swap-side="request" data-swap-index="${index}"></select><div class="swap-time-grid"><label>Start<input class="swap-entry-start" data-swap-side="request" data-swap-index="${index}" type="time"></label><label>Finish<input class="swap-entry-finish" data-swap-side="request" data-swap-index="${index}" type="time"></label></div></div><div><span class="eyebrow">Replacement shift</span><select class="swap-entry-shift" data-swap-side="partner" data-swap-index="${index}"></select><div class="swap-time-grid"><label>Start<input class="swap-entry-start" data-swap-side="partner" data-swap-index="${index}" type="time"></label><label>Finish<input class="swap-entry-finish" data-swap-side="partner" data-swap-index="${index}" type="time"></label></div></div></div></div>`;
  function hydrateSwapEntry(card,index,date){
    const req=card.querySelector('[data-swap-side="request"].swap-entry-shift'),partner=card.querySelector('[data-swap-side="partner"].swap-entry-shift');
    const row=swapRosterRow(date),code=swapEffectiveCode(row);
    populateSwapShift(req,date,current.settings.homeLine,code);populateSwapShift(partner,date,'','');
    const rt=swapTimes(date,req.value),pt=swapTimes(date,partner.value);
    card.querySelector('[data-swap-side="request"].swap-entry-start').value=row?.start||rt[0]||'';card.querySelector('[data-swap-side="request"].swap-entry-finish').value=row?.finish||rt[1]||'';
    card.querySelector('[data-swap-side="partner"].swap-entry-start').value=pt[0]||'';card.querySelector('[data-swap-side="partner"].swap-entry-finish').value=pt[1]||'';
  }
  function renderSwapEntries(){
    const wrap=$('#swapMultiEntries');if(!wrap)return;wrap.innerHTML='';
    swapState.requestDates.forEach((date,i)=>{const holder=document.createElement('div');holder.innerHTML=swapEntryCard(i,date);const card=holder.firstElementChild;wrap.appendChild(card);hydrateSwapEntry(card,i,date);});
    $$('#swapMultiEntries .swap-remove-date').forEach(b=>b.onclick=()=>{const i=Number(b.dataset.swapIndex);swapState.requestDates.splice(i,1);renderSwapEntries();});
    $$('#swapMultiEntries .swap-entry-date').forEach(input=>input.onchange=()=>{const i=Number(input.dataset.swapIndex),d=parseDate(input.value);if(d){swapState.requestDates[i]=d;renderSwapEntries();renderSwapCalendar(localISO(d));}});
    $$('#swapMultiEntries .swap-entry-shift').forEach(sel=>sel.onchange=()=>{const i=Number(sel.dataset.swapIndex),side=sel.dataset.swapSide,date=swapState.requestDates[i],t=swapTimes(date,sel.value);const card=sel.closest('.swap-entry-card');card.querySelector(`[data-swap-side="${side}"] .swap-entry-start`).value=t[0]||'';card.querySelector(`[data-swap-side="${side}"] .swap-entry-finish`).value=t[1]||'';});
  }
  const syncSwapMode=()=>{
    const roster=swapMode==='roster';
    $('#swapSingleFields')?.toggleAttribute('hidden',false);
    $('#swapRosterNote')?.toggleAttribute('hidden',!roster);
    $('#swapCalendarWrap')?.toggleAttribute('hidden',false);
    if(roster){
      const d=swapDateValue('#swapRequestDate')||new Date();
      const pe=swapFmtPE(d);
      $('#swapRequestShift').innerHTML=`<option value="${pe}">${pe}</option>`;
      $('#swapPartnerShift').innerHTML=`<option value="${pe}">${pe}</option>`;
      $('#swapRequestStart').value='';$('#swapRequestFinish').value='';
      $('#swapPartnerStart').value='';$('#swapPartnerFinish').value='';
    }else syncSwapTimes();
  };
  const openShiftSwap=()=>{
    const sheet=$('#shiftSwapSheet');if(!sheet)return;swapMode='single';swapState.requestDates=[];swapState.partnerDates=[];
    if($('#swapRequestingName'))$('#swapRequestingName').textContent=current.settings.employeeName||'—';if($('#swapRequestingService'))$('#swapRequestingService').textContent=`Service No: ${current.settings.serviceNumber||'—'}`;
    const today=new Date();const d=rosterTimeline().get(localISO(today))?.row?today:today;
    $('#swapRequestDate').value=localISO(d);$('#swapPartnerDate').value=localISO(d);$('#swapPartnerName').value='';$('#swapPartnerService').value='';$('#swapContingent').checked=false;$('#swapNeutralCost').checked=false;$('#swapOthers').value='';$('#swapOthersWrap').hidden=true;
    // Multi-day swap has been retired; remove any stale control left by an older cached HTML.
    $$('#shiftSwapSheet [data-swap-mode="multi"]').forEach(b=>b.remove());
    $$('#shiftSwapSheet .swap-mode').forEach(b=>{if(b.dataset.swapMode!=='single'&&b.dataset.swapMode!=='roster')b.remove()});
    $$('#shiftSwapSheet [data-swap-mode]').forEach(b=>b.classList.toggle('active',b.dataset.swapMode==='single'));renderSwapCalendar(localISO(d));fillSwapSide('request',d);fillSwapSide('partner',d);syncSwapMode();sheet.hidden=false;
  };
  const closeShiftSwap=()=>{if($('#shiftSwapSheet'))$('#shiftSwapSheet').hidden=true};
  const clearSwapValidation=()=>{$$('#shiftSwapSheet .swap-field-missing').forEach(el=>el.classList.remove('swap-field-missing'));};
  const markSwapMissing=el=>{if(el){el.classList.add('swap-field-missing');}};
  const validateShiftSwap=()=>{
    clearSwapValidation();
    const missing=[];
    const required=[
      ['#swapPartnerName',()=>String($('#swapPartnerName')?.value||'').trim()],
      ['#swapPartnerService',()=>String($('#swapPartnerService')?.value||'').trim()],
      ['#swapRequestDate',()=>$('#swapRequestDate')?.value],
      ['#swapPartnerDate',()=>$('#swapPartnerDate')?.value]
    ];
    required.forEach(([sel,get])=>{if(!get()){const el=$(sel);markSwapMissing(el);missing.push(el);}});
    if(swapMode!=='roster'){
      ['#swapRequestShift','#swapRequestStart','#swapRequestFinish','#swapPartnerShift','#swapPartnerStart','#swapPartnerFinish'].forEach(sel=>{const el=$(sel);if(!el?.value){markSwapMissing(el);missing.push(el);}});
    }
    if($('#swapContingent')?.checked&&!String($('#swapOthers')?.value||'').trim()){
      const el=$('#swapOthers');markSwapMissing(el);missing.push(el);
    }
    if(!missing.length)return true;
    const first=missing[0];first?.scrollIntoView({behavior:'smooth',block:'center'});first?.focus?.();
    toast('Please complete the highlighted fields');
    return false;
  };
  async function generateShiftSwap(){
    if(!validateShiftSwap())return;
    const reqName=String($('#swapRequestingName')?.textContent||'').trim();
    const reqService=String(current.settings.serviceNumber||'').trim();
    const partnerName=String($('#swapPartnerName')?.value||'').trim();
    const partnerService=String($('#swapPartnerService')?.value||'').trim();
    if(!reqName||!reqService){toast('Add your name and service number in Settings');return}
    if(!partnerName||!partnerService){toast('Enter the replacement employee details');return}

    let entries=[],filenameDate;
    if(swapMode==='multi'){
      if(!swapState.requestDates.length){toast('Add at least one swap date');return}
      const cards=$$('#swapMultiEntries .swap-entry-card');
      cards.forEach((card,i)=>{
        const date=swapState.requestDates[i];
        const rq=card.querySelector('[data-swap-side="request"].swap-entry-shift')?.value||'';
        const ps=card.querySelector('[data-swap-side="partner"].swap-entry-shift')?.value||'';
        entries.push({
          request:{date,shift:rq,start:card.querySelector('[data-swap-side="request"].swap-entry-start')?.value||'',finish:card.querySelector('[data-swap-side="request"].swap-entry-finish')?.value||''},
          partner:{date,shift:ps,start:card.querySelector('[data-swap-side="partner"].swap-entry-start')?.value||'',finish:card.querySelector('[data-swap-side="partner"].swap-entry-finish')?.value||''}
        });
      });
    }else{
      const rd=swapDateValue('#swapRequestDate'),pd=swapDateValue('#swapPartnerDate');
      if(!rd||!pd){toast('Select both dates');return}
      if(swapMode==='roster'){
        filenameDate=rd;
        entries=[{request:{date:null,shift:swapFmtPE(rd),start:'',finish:''},partner:{date:null,shift:swapFmtPE(pd),start:'',finish:''}}];
      }else{
        entries=[{
          request:{date:rd,shift:$('#swapRequestShift').value,start:$('#swapRequestStart').value,finish:$('#swapRequestFinish').value},
          partner:{date:pd,shift:$('#swapPartnerShift').value,start:$('#swapPartnerStart').value,finish:$('#swapPartnerFinish').value}
        }];
      }
    }
    if(!entries.length){toast('Add a swap date');return}

    const contingent=Boolean($('#swapContingent')?.checked);
    const neutralCost=Boolean($('#swapNeutralCost')?.checked);
    const others=String($('#swapOthers')?.value||'').trim();
    const todayText=swapFmtDate(new Date());
    try{
      const document=await FormPdf.create('swap');
      const map=document.map;
      const fmtTime=v=>String(v||'').replace(':','');
      for(const {request:a,partner:b} of entries){
        const page=await document.addPage();
        map.placeholders.forEach(rect=>page.rectangle(rect));
        await page.text({...map.identity.requestName,label:'Requesting employee name'},reqName);
        await page.text({...map.identity.requestService,label:'Requesting service number'},reqService);
        await page.text({...map.identity.partnerName,label:'Replacement employee name'},partnerName);
        await page.text({...map.identity.partnerService,label:'Replacement service number'},partnerService);
        const drawPosition=async(rows,column,entry)=>{
          const [x,width]=map.columns[column];
          const values={date:entry.date?swapFmtDate(entry.date):'',shift:entry.shift,start:fmtTime(entry.start),finish:fmtTime(entry.finish)};
          for(const key of ['date','shift','start','finish']){
            const [top,bottom]=rows[key];
            await page.text({x,y:top,width,height:bottom-top,size:key==='date'?24:25,bold:true,label:'Shift '+key},values[key]);
          }
        };
        // Preserve reciprocal mapping: original shift on the left, requested shift on the right.
        await drawPosition(map.requestRows,'original',a);
        await drawPosition(map.requestRows,'requested',b);
        await drawPosition(map.partnerRows,'original',b);
        await drawPosition(map.partnerRows,'requested',a);
        page.check(map.boxes.contingent,contingent);
        page.check(map.boxes.neutralCost,neutralCost);
        if(contingent)await page.text({...map.others,label:'Others involved'},others);
        for(const [fields,employee,number] of [[map.requestConfirmation,reqName,reqService],[map.partnerConfirmation,partnerName,partnerService]]){
          await page.text({...fields.name,label:'Employee confirmation name'},employee);
          await page.text({...fields.service,label:'Employee confirmation service number'},number);
          await page.text(fields.date,todayText);
        }
      }
      await FormPdfViewer.show(await document.save(),FormPdf.filename('Shift Swap Form',localISO(filenameDate||entries[0].request.date),partnerName));
      toast(entries.length>1?`${entries.length} shift swap forms generated`:'Shift swap form generated');
    }catch(error){
      console.error(error);
      toast(error.message||'Could not generate shift swap form');
    }
  }

  const isWorkingForShare=row=>Boolean((row?.entered??Boolean(row?.code))&&row?.code&&row.type!=='Off'&&!SHIFT_DATA[row.code]?.leaveType);
  const sharedShiftType=row=>{const [h,m]=(row.start||'00:00').split(':').map(Number),start=h*60+m;if(start>=19*60&&start<=20*60)return'Night';if(start<12*60)return'Day';return'Arvo'};
  const icsDate=d=>`${d.getFullYear()}${String(d.getMonth()+1).padStart(2,'0')}${String(d.getDate()).padStart(2,'0')}`;
  function rosterShareEntries(range){
    const entries=rosterTimeline(),today=startOfRosterDay(new Date());let from=today,to=addRosterDays(today,27);
    if(range==='6weeks')to=addRosterDays(today,41);
    else if(range==='12weeks')to=addRosterDays(today,83);
    if(range==='current'){from=parseDate(current.startDate);to=addRosterDays(from,13)}
    else if(range==='future'){const future=[...entries.values()].filter(e=>e.date>=today&&isWorkingForShare(e.row)).sort((a,b)=>a.date-b.date);to=future.length?future[future.length-1].date:today}
    return [...entries.values()].filter(e=>e.date>=from&&e.date<=to&&isWorkingForShare(e.row)).sort((a,b)=>a.date-b.date);
  }
  async function shareRoster(range){
    const entries=rosterShareEntries(range||'4weeks');if(!entries.length){toast('No working days found in that period');return}
    const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//PTA ShiftMate//Roster//EN','CALSCALE:GREGORIAN','METHOD:PUBLISH','X-WR-CALNAME:PTA ShiftMate Roster'];
    entries.forEach(e=>lines.push('BEGIN:VEVENT',`UID:pta-shiftmate-${e.key}@local`,`DTSTAMP:${new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z')}`,`DTSTART;VALUE=DATE:${icsDate(e.date)}`,`DTEND;VALUE=DATE:${icsDate(addRosterDays(e.date,1))}`,`SUMMARY:Working - ${sharedShiftType(e.row)}`,'END:VEVENT'));
    lines.push('END:VCALENDAR');const file=new File([lines.join('\r\n')],`PTA-ShiftMate-Roster-${localISO(new Date())}.ics`,{type:'text/calendar'});
    try{if(navigator.canShare?.({files:[file]}))await navigator.share({title:'PTA ShiftMate roster',files:[file]});else{const url=URL.createObjectURL(file),a=document.createElement('a');a.href=url;a.download=file.name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('Roster calendar created')}}catch(error){if(error?.name!=='AbortError')toast('Could not share roster')}
  }
  $('#homeCycleSelect').onchange=e=>selectAppCycle(e.target.value);
  $$('[data-go]').forEach(b=>b.onclick=()=>{if(typeof closeShiftSwap==='function')closeShiftSwap();go(b.dataset.go)});
  const calendarMonths=$('#calendarMonths');
  if(calendarMonths)calendarMonths.addEventListener('scroll',()=>{
    updateCalendarTodayButton();
    if(calendarExpanding)return;
    const nearBottom=calendarMonths.scrollTop+calendarMonths.clientHeight>calendarMonths.scrollHeight-260;
    const nearTop=calendarMonths.scrollTop<180;
    const earliest=earliestSavedActualDate(),focusMonth=new Date(calendarCursor.getFullYear(),calendarCursor.getMonth(),1);
    const earliestMonth=earliest?new Date(earliest.getFullYear(),earliest.getMonth(),1):focusMonth;
    if(!nearBottom&&!nearTop)return;
    if(nearTop){
      const desiredFirst=new Date(focusMonth.getFullYear(),focusMonth.getMonth()-calendarWindowPast,1);
      if(desiredFirst<=earliestMonth)return;
    }
    calendarExpanding=true;
    let loadingTimer=setTimeout(()=>showCalendarLoading(true),120);
    setTimeout(()=>{
      if(nearTop)calendarWindowPast+=6;else calendarWindowFuture+=6;
      renderCalendar('',nearTop?'prepend':'position');
      requestAnimationFrame(()=>{clearTimeout(loadingTimer);showCalendarLoading(false);calendarExpanding=false});
    },40);
  },{passive:true});
  
function installDismissibleSheets(){
  const sheets=[
    document.getElementById('leaveFormSheet'),
    document.getElementById('bookOffSheet'),
    document.getElementById('shareRosterSheet')
  ].filter(Boolean);

  const closeRosterDetails=()=>{
    document.querySelectorAll('#roster .roster-control-module.open').forEach(card=>card.classList.remove('open'));
  };

  const closeSheet=(sheet)=>{
    if(!sheet)return;
    if(sheet.id==='leaveFormSheet' && typeof closeLeaveFormSheet==='function'){closeLeaveFormSheet();return}
    if(sheet.id==='bookOffSheet' && typeof closeBookOffChoice==='function'){closeBookOffChoice();return}
    sheet.hidden=true;
  };

  // Explicit close controls.
  document.addEventListener('click',e=>{
    if(e.target.closest('#roster .roster-detail-close')){
      e.preventDefault(); e.stopPropagation(); closeRosterDetails(); return;
    }
    if(e.target.closest('#leaveFormCancel')){ e.preventDefault(); if(typeof closeLeaveFormSheet==='function')closeLeaveFormSheet(); return; }
    if(e.target.closest('#bookOffCancel')){ e.preventDefault(); if(typeof closeBookOffChoice==='function')closeBookOffChoice(); return; }
    if(e.target.closest('#shareRosterCancel')){ e.preventDefault(); const s=document.getElementById('shareRosterSheet'); if(s)s.hidden=true; return; }
  },true);

  // Tap outside.
  document.addEventListener('click',e=>{
    const openRoster=e.target.closest?.('#roster .roster-control-module.open');
    const detailBackdrop=e.target.closest?.('#roster .roster-detail-backdrop');
    if(detailBackdrop){ e.preventDefault(); closeRosterDetails(); return; }

    for(const sheet of sheets){
      if(!sheet.hidden && e.target===sheet){ closeSheet(sheet); return; }
    }
  });

  // Swipe down on sheet headers / sheet surface, but allow normal scrolling.
  const attachSwipe=(surface,closeFn)=>{
    if(!surface || surface.dataset.swipeDismissInstalled==='true')return;
    surface.dataset.swipeDismissInstalled='true';
    let startY=0,startX=0,tracking=false;
    surface.addEventListener('touchstart',e=>{
      if(e.touches.length!==1)return;
      startY=e.touches[0].clientY; startX=e.touches[0].clientX; tracking=true;
    },{passive:true});
    surface.addEventListener('touchend',e=>{
      if(!tracking)return;
      tracking=false;
      const t=e.changedTouches[0];
      const dy=t.clientY-startY, dx=Math.abs(t.clientX-startX);
      if(dy>85 && dx<60){
        const scroller=surface.closest('.share-sheet-card,.day-details')||surface;
        if((scroller.scrollTop||0)<=2) closeFn();
      }
    },{passive:true});
  };

  document.querySelectorAll('#roster .day-details').forEach(el=>attachSwipe(el,closeRosterDetails));
  sheets.forEach(sheet=>{
    const card=sheet.querySelector('.share-sheet-card')||sheet;
    attachSwipe(card,()=>closeSheet(sheet));
  });
}

const syncViewport=()=>{const vv=window.visualViewport;document.documentElement.style.setProperty('--app-vh',`${vv?.height||window.innerHeight}px`);const nav=document.querySelector('.bottom-nav');if(nav)document.documentElement.style.setProperty('--bottom-nav-h',`${Math.ceil(nav.getBoundingClientRect().height)}px`);requestAnimationFrame(()=>{if(nav){nav.style.bottom='0px';nav.style.left='0px';nav.style.right='0px'}sizeCalendarViewport()})};
  window.addEventListener('resize',syncViewport,{passive:true});window.addEventListener('orientationchange',syncViewport,{passive:true});window.addEventListener('pageshow',syncViewport,{passive:true});document.addEventListener('visibilitychange',()=>{if(!document.hidden)syncViewport()});window.visualViewport?.addEventListener('resize',syncViewport,{passive:true});window.visualViewport?.addEventListener('scroll',syncViewport,{passive:true});installDismissibleSheets();
  installShiftDetailsPortal();
  requestAnimationFrame(()=>requestAnimationFrame(syncViewport));
  if($('#calendarOtCompare'))$('#calendarOtCompare').onclick=()=>{calendarOtCompareMode=!calendarOtCompareMode;if(!calendarOtCompareMode){calendarOtSelections.clear();$$('.calendar-day.ot-multi-selected').forEach(x=>x.classList.remove('ot-multi-selected'));hideCalendarPaySummary()}updateCalendarOtCompareButton()};
  $('#calendarTodayFloat').onclick=()=>{
    const target=$('#calendarMonths')?.querySelector(`[data-key="${localISO(new Date())}"]`);
    if(target)scrollCalendarToTarget(target,'smooth');
  };
  $('#shareRoster').onclick=()=>{$('#shareRosterSheet').hidden=false};
  $('#shareRosterCancel').onclick=()=>{$('#shareRosterSheet').hidden=true};
  if($('#homeGenerateSwap'))$('#homeGenerateSwap').onclick=openShiftSwap;
  if($('#shiftSwapCancel'))$('#shiftSwapCancel').onclick=closeShiftSwap;
  if($('#shiftSwapSheet'))$('#shiftSwapSheet').onclick=e=>{if(e.target===$('#shiftSwapSheet'))closeShiftSwap()};
  const shiftSwapSheet=$('#shiftSwapSheet'),shiftSwapCard=shiftSwapSheet?.querySelector('.shift-swap-card');
  if(shiftSwapCard){
    let swapDragStartY=0,swapDragY=0,swapDragStartedAt=0,swapDragging=false;
    shiftSwapCard.addEventListener('touchstart',e=>{
      if(shiftSwapSheet?.hidden||e.touches.length!==1)return;
      const touch=e.touches[0],rect=shiftSwapCard.getBoundingClientRect();
      if(touch.clientY-rect.top>92||e.target.closest('button,input,select,textarea'))return;
      swapDragStartY=touch.clientY;swapDragY=0;swapDragStartedAt=Date.now();swapDragging=true;
      shiftSwapCard.style.transition='none';
    },{passive:true});
    shiftSwapCard.addEventListener('touchmove',e=>{
      if(!swapDragging||e.touches.length!==1)return;
      swapDragY=Math.max(0,e.touches[0].clientY-swapDragStartY);
      shiftSwapCard.style.transform=`translateY(${Math.min(180,swapDragY)}px)`;
    },{passive:true});
    const finishSwapDrag=()=>{
      if(!swapDragging)return;
      const elapsed=Math.max(1,Date.now()-swapDragStartedAt),velocity=swapDragY/elapsed;
      swapDragging=false;shiftSwapCard.style.transition='transform .18s ease';
      if(swapDragY>=72||velocity>.55){
        shiftSwapCard.style.transform='translateY(110%)';
        setTimeout(()=>{closeShiftSwap();shiftSwapCard.style.transform='';shiftSwapCard.style.transition=''},160);
      }else{
        shiftSwapCard.style.transform='';
        setTimeout(()=>{shiftSwapCard.style.transition=''},190);
      }
    };
    shiftSwapCard.addEventListener('touchend',finishSwapDrag,{passive:true});
    shiftSwapCard.addEventListener('touchcancel',finishSwapDrag,{passive:true});
  }
  $$('#shiftSwapSheet [data-swap-mode]').forEach(b=>b.onclick=()=>{swapMode=b.dataset.swapMode;$$('#shiftSwapSheet [data-swap-mode]').forEach(x=>x.classList.toggle('active',x===b));syncSwapMode()});
  if($('#swapRequestDate'))$('#swapRequestDate').onchange=()=>{const d=swapDateValue('#swapRequestDate');if(d){renderSwapCalendar(localISO(d));fillSwapSide('request',d)}};
  if($('#swapPartnerDate'))$('#swapPartnerDate').onchange=()=>{const d=swapDateValue('#swapPartnerDate');if(d)fillSwapSide('partner',d)};
  if($('#swapRequestShift'))$('#swapRequestShift').onchange=syncSwapTimes;
  if($('#swapPartnerShift'))$('#swapPartnerShift').onchange=syncSwapTimes;
  if($('#swapContingent'))$('#swapContingent').onchange=e=>{if($('#swapOthersWrap'))$('#swapOthersWrap').hidden=!e.target.checked};
  ['#swapPartnerName','#swapPartnerService','#swapRequestDate','#swapPartnerDate','#swapRequestShift','#swapRequestStart','#swapRequestFinish','#swapPartnerShift','#swapPartnerStart','#swapPartnerFinish','#swapOthers'].forEach(sel=>{const el=$(sel);if(el)el.addEventListener('input',()=>el.classList.remove('swap-field-missing'));if(el)el.addEventListener('change',()=>el.classList.remove('swap-field-missing'));});
  if($('#generateShiftSwap'))$('#generateShiftSwap').onclick=()=>generateShiftSwap().catch(error=>{console.error(error);toast('Could not generate shift swap form')});

  const closeLeaveFormSheet=()=>{const sheet=$('#leaveFormSheet'),card=sheet?.querySelector('.leave-form-sheet-card');if(card){card.style.transform='';card.style.transition=''}if(sheet)sheet.hidden=true;pendingLeaveDocument=null};
  if($('#homeGenerateLeave'))$('#homeGenerateLeave').onclick=openLeaveFormFromHome;
  if($('#bookOffRosterAdjustment'))$('#bookOffRosterAdjustment').onclick=acceptRosterAdjustment;
  if($('#bookOffConfirm'))$('#bookOffConfirm').onclick=confirmBookOff;
  if($('#bookOffCancel'))$('#bookOffCancel').onclick=closeBookOffChoice;
  if($('#bookOffSheet'))$('#bookOffSheet').onclick=e=>{if(e.target===$('#bookOffSheet'))closeBookOffChoice()};
  if($('#leaveFormCancel'))$('#leaveFormCancel').onclick=closeLeaveFormSheet;
  if($('#leaveFormSheet'))$('#leaveFormSheet').onclick=e=>{if(e.target===$('#leaveFormSheet'))closeLeaveFormSheet()};
  const leaveSheet=$('#leaveFormSheet'),leaveSheetCard=leaveSheet?.querySelector('.leave-form-sheet-card');
  if(leaveSheetCard){
    let dragStartY=0,dragY=0,dragStartedAt=0,dragging=false;
    leaveSheetCard.addEventListener('touchstart',e=>{
      if(leaveSheet?.hidden||e.touches.length!==1)return;
      const touch=e.touches[0],rect=leaveSheetCard.getBoundingClientRect();
      if(touch.clientY-rect.top>92||e.target.closest('button,input,select,textarea'))return;
      dragStartY=touch.clientY;dragY=0;dragStartedAt=Date.now();dragging=true;
      leaveSheetCard.style.transition='none';
    },{passive:true});
    leaveSheetCard.addEventListener('touchmove',e=>{
      if(!dragging||e.touches.length!==1)return;
      dragY=Math.max(0,e.touches[0].clientY-dragStartY);
      leaveSheetCard.style.transform=`translateY(${Math.min(180,dragY)}px)`;
    },{passive:true});
    const finishLeaveDrag=()=>{
      if(!dragging)return;
      const elapsed=Math.max(1,Date.now()-dragStartedAt),velocity=dragY/elapsed;
      dragging=false;leaveSheetCard.style.transition='transform .18s ease';
      if(dragY>=72||velocity>.55){leaveSheetCard.style.transform='translateY(110%)';setTimeout(closeLeaveFormSheet,160)}
      else{leaveSheetCard.style.transform='';setTimeout(()=>{leaveSheetCard.style.transition=''},190)}
    };
    leaveSheetCard.addEventListener('touchend',finishLeaveDrag,{passive:true});
    leaveSheetCard.addEventListener('touchcancel',finishLeaveDrag,{passive:true});
  }
  if($('#generateLeaveDocument'))$('#generateLeaveDocument').onclick=()=>generateLeaveForm(pendingLeaveDocument);
  if($('#leaveFormStart'))$('#leaveFormStart').onchange=renderLeaveHoursFields;
  if($('#leaveFormEnd'))$('#leaveFormEnd').onchange=renderLeaveHoursFields;
  if($('#leaveFormType'))$('#leaveFormType').onchange=()=>{};
  $$('#shareRosterSheet [data-share-range]').forEach(b=>b.onclick=async()=>{const range=b.dataset.shareRange;$('#shareRosterSheet').hidden=true;await shareRoster(range)});
  $('#backToUpcomingPay').onclick=()=>{const upcoming=upcomingPayCycle();if(upcoming){selectedPayCycleId=upcoming.id;renderPayScreen()}};

  $('#startDate').onchange=()=>{current.startDate=$('#startDate').value;resolveAgreementSettings();buildRoster()};
  if($('#periodEndDate'))$('#periodEndDate').onchange=()=>{
    const endValue=$('#periodEndDate').value;
    if(!endValue)return;
    const end=parseDate(endValue),start=addRosterDays(end,-13);
    current.startDate=localISO(start);
    $('#startDate').value=current.startDate;
    resolveAgreementSettings();
    buildRoster();
  };
  if($('#homeStartDate'))$('#homeStartDate').onchange=()=>{current.startDate=$('#homeStartDate').value;buildRoster()};
  ['classification','homeLine','otTarget'].forEach(id=>{
    const el=$('#'+id);if(!el)return;
    el.addEventListener(el.type==='checkbox'?'change':'input',()=>{
      readSettingsFromForm();
      if(id==='homeLine'){
        // Blank/unentered cards belong to the selected Home line dynamically.
        // Do not rewrite manually entered actual shifts or their worked-line data.
        current.days.forEach(row=>{
          if(!Boolean(row.entered??row.code)){
            row.workedRosterLine='';
            row.offline=false;
          }
        });
        AppStorage.saveCurrent(current);
      }
      buildRoster();
    });
  });
  $('#rosterLineNumber').addEventListener('change',e=>{
    const profile=currentProjectionProfile();if(!profile)return;
    const selected=Number(e.target.value)||0;
    current.settings.rosterLineNumber=selected?Math.min(profile.lineCount,Math.max(1,selected)):0;
    current.settings.rosterLineAnchorDate=selected?localISO(projectionFortnightStartForProfile(new Date(),profile)):'';
    AppStorage.saveCurrent(current);buildRoster();
  });
  $('#clearRoster').onclick=()=>{if(confirm('Clear all shift codes for this fortnight?')){current.days=Array.from({length:14},emptyDay);buildRoster()}};
  $('#rosterSaveCycle').onclick=saveCycle;
  $('#rosterNewCycle').onclick=startNextFortnight;
  if($('#homeNewCycle'))$('#homeNewCycle').onclick=startNextFortnight;
  if($('#homeSettingsSummary'))$('#homeSettingsSummary').onclick=()=>go('settings');
  $('#saveCurrent').onclick=saveSettings;
  $('#resetApp').onclick=()=>{if(confirm('Delete the current roster and all saved pay cycles?')){AppStorage.clearAll();location.reload()}};
  $('#backSaved').onclick=renderSaved;
  $('#saveSavedDetails').onclick=saveSavedDetails;
  $('#editSavedCycle').onclick=editSavedCycle;
  if($('#savedFilter'))$('#savedFilter').onchange=renderSaved;
  if($('#exportBackup'))$('#exportBackup').onclick=exportBackup;
  if($('#importBackup'))$('#importBackup').onchange=e=>importBackup(e.target.files?.[0]);

  buildRoster();
  loadSettingsIntoForm();
  if('serviceWorker' in navigator){
    window.addEventListener('load',()=>navigator.serviceWorker.register('./service-worker.js').catch(()=>{}));
  }
})();
