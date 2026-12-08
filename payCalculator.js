window.PayCalc = (() => {
  const mins=t=>{const [h,m]=String(t||'00:00').split(':').map(Number);return h*60+m};
  const dayGroup=day=>day===0?'sun':day<=4?'monthu':day===5?'fri':'sat';
  const iso=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  const dateAt=(d,minutes)=>{const x=new Date(d);x.setHours(0,0,0,0);x.setMinutes(minutes);return x};
  const addDays=(d,n)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x};
  const easterSunday=year=>{
    const a=year%19,b=Math.floor(year/100),c=year%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451),month=Math.floor((h+l-7*m+114)/31),day=((h+l-7*m+114)%31)+1;
    return new Date(year,month-1,day);
  };
  const nthMonday=(year,month,n)=>{const d=new Date(year,month,1);d.setDate(1+((8-d.getDay())%7)+(n-1)*7);return d};
  const lastMonday=(year,month)=>{const d=new Date(year,month+1,0);d.setDate(d.getDate()-((d.getDay()+6)%7));return d};
  const observedFixed=(year,month,day,boxing=false)=>{
    const actual=new Date(year,month,day),dow=actual.getDay();
    if(boxing && (dow===0||dow===1)){const d=new Date(actual);d.setDate(actual.getDate()+(dow===0?2:1));return d}
    if(dow===6){const d=new Date(actual);d.setDate(actual.getDate()+2);return d}
    if(dow===0){const d=new Date(actual);d.setDate(actual.getDate()+1);return d}
    return actual;
  };
  const waPublicHolidays=(year,custom='')=>{
    const e=easterSunday(year);
    const entries=[
      [observedFixed(year,0,1),"New Year's Day"],
      [observedFixed(year,0,26),"Australia Day"],
      [nthMonday(year,2,1),'Labour Day'],
      [addDays(e,-2),'Good Friday'],[e,'Easter Sunday'],[addDays(e,1),'Easter Monday'],
      [observedFixed(year,3,25),'ANZAC Day'],
      [nthMonday(year,5,1),'Western Australia Day'],
      [lastMonday(year,8),"Sovereign's Birthday"],
      [observedFixed(year,11,25),'Christmas Day'],
      [observedFixed(year,11,26,true),'Boxing Day']
    ];
    const map=new Map(entries.map(([d,n])=>[iso(d),n]));
    String(custom||'').split(',').map(x=>x.trim()).filter(/^\d{4}-\d{2}-\d{2}$/.test.bind(/^\d{4}-\d{2}-\d{2}$/)).forEach(x=>map.set(x,'Proclaimed public holiday'));
    return map;
  };
  const holidayMapForRange=(start,custom)=>{
    const map=new Map();
    for(let y=start.getFullYear()-1;y<=start.getFullYear()+2;y++) waPublicHolidays(y,custom).forEach((v,k)=>map.set(k,v));
    return map;
  };
  const splitInterval=(date,startMin,durationMin)=>{
    const out=[];let cursor=dateAt(date,startMin),remaining=durationMin;
    while(remaining>0){const next=new Date(cursor);next.setHours(24,0,0,0);const chunk=Math.min(remaining,(next-cursor)/60000);out.push({date:new Date(cursor.getFullYear(),cursor.getMonth(),cursor.getDate()),minutes:chunk,start:new Date(cursor)});cursor=new Date(cursor.getTime()+chunk*60000);remaining-=chunk}
    return out;
  };
  const annualTax=income=>{if(income<=18200)return 0;let tax=0;if(income<=45000)tax=(income-18200)*.15;else if(income<=135000)tax=4020+(income-45000)*.30;else if(income<=190000)tax=31020+(income-135000)*.37;else tax=51370+(income-190000)*.45;return tax+income*.02};
  const paydayFor=startDate=>{
    const next=addDays(new Date(startDate+'T00:00:00'),14);
    return addDays(next,(3-next.getDay()+7)%7+7);
  };
  // Schedule 1 resident scales 1 and 2: F2024L00664 and F2025L00647 use these same coefficients.
  const residentScales2024To2026={
    1:[[150,.16,.16],[371,.2117,7.7550],[515,.189,-.6702],[932,.3227,68.2367],
      [2246,.32,65.7202],[3303,.39,222.9510],[Infinity,.47,487.2587]],
    2:[[361,0,0],[500,.16,57.8462],[625,.26,107.8462],[721,.18,57.8462],
      [865,.189,64.3365],[1282,.3227,180.0385],[2596,.32,176.5769],
      [3653,.39,358.3077],[Infinity,.47,650.6154]]
  };
  // ATO Schedule 1 (F2026L00716), effective 1 July 2026, resident scales 1 and 2.
  const residentScales={
    1:[[188,.15,.15],[371,.2084,11.0185],[515,.179,.1066],[932,.3227,74.1674],
      [2246,.32,71.6508],[3303,.39,228.8816],[Infinity,.47,493.1893]],
    2:[[362,0,0],[538,.15,54.3462],[673,.25,108.2135],[721,.17,54.3473],
      [865,.179,60.8377],[1282,.3227,185.1935],[2596,.32,181.7319],
      [3653,.39,363.4627],[Infinity,.47,655.7704]]
  };
  function withholding(taxable,settings,paymentDate){
    if(!taxable)return 0;
    const extra=Number(settings.extraTax)||0;
    if(paymentDate<'2024-07-01')return Math.max(0,Math.round(annualTax(taxable*26)/26+extra));
    const scales=paymentDate<'2026-07-01'?residentScales2024To2026:residentScales;
    const weekly=Math.floor(taxable/2)+.99;
    const [,a,b]=scales[Number(settings.paygScale)===1?1:2].find(([limit])=>weekly<limit);
    return Math.max(0,Math.round(weekly*a-b)*2+extra);
  }
  // ATO Schedule 1 allowance guidance, table 2. Use the payment income year.
  function mileageForWithholding(details,total,settings,paymentDate,warnings){
    if(!total||settings.mileagePayg==='excluded')return {amount:0,status:'excluded'};
    if(!settings.mileagePayg||settings.mileagePayg==='unconfirmed'||settings.mileagePayg==='full')return {amount:total,status:'fully included'};
    if(settings.mileagePayg==='cents-per-km'){
      const prior=String(settings.mileagePriorKm??'').trim();
      const km=Number(prior);
      const rate=paymentDate>='2026-07-01'&&paymentDate<'2027-07-01'?.91:
        paymentDate>='2024-07-01'&&paymentDate<'2026-07-01'?.88:null;
      if(prior&&Number.isFinite(km)&&km>=0&&rate!=null){
        let remaining=Math.max(0,5000-km);
        const exempt=details.reduce((sum,item)=>{
          const eligible=Math.min(remaining,item.distance);
          remaining-=eligible;
          return sum+Math.min(item.amount,eligible*Math.min(rate,item.rate));
        },0);
        return {amount:Math.round(Math.max(0,total-exempt)*100)/100,status:'ATO cents-per-km method'};
      }
      warnings.add('Mileage PAYG is unconfirmed. The estimate excludes mileage until prior business kilometres and an applicable ATO rate are available.');
    }else{
      warnings.add('Mileage PAYG is unconfirmed. The estimate excludes mileage until you select a verified treatment in settings.');
    }
    return {amount:0,status:'unconfirmed'};
  }
  const qualifiesEarlyLate=(start,finish)=>{const s=mins(start),f=mins(finish);return (s>=61&&s<=239)||(f>=61&&f<=239)};
  const operationalShiftType=code=>{
    const c=String(code||'').trim().toUpperCase();
    if(/^\d+[AM]$/.test(c))return 'delta';
    if(/^[A-Z]+$/.test(c))return 'station';
    if(/^\d+/.test(c))return 'tango';
    return 'other';
  };
  const otMultiplierForDate=(date,settings)=>{
    const dow=date.getDay();
    return (dow===0||dow===6)?settings.weekendOtMult:settings.addHoursMult;
  };

  const designatedLineForRoster=line=>(window.DESIGNATED_LINE_BY_ROSTER||{})[line]||line;
  const lineAllowanceDistance=(homeRoster,workedRoster,stationCode)=>{
    const home=designatedLineForRoster(homeRoster),worked=designatedLineForRoster(workedRoster);
    if(!home||!worked||home===worked)return 0;
    let matrixKey=home;
    if(home==='NORTHERN_MANDURAH')matrixKey=worked==='SOUTHERN_MANDURAH'?'NORTHERN_MANDURAH_AUBINGROVE':'NORTHERN_MANDURAH_BULLCREEK';
    const validatedTable=(window.LINE_ALLOWANCE_VALIDATED_KM||{})[matrixKey];
    if(stationCode&&validatedTable&&Object.prototype.hasOwnProperty.call(validatedTable,stationCode))return Number(validatedTable[stationCode]);
    const table=(window.LINE_ALLOWANCE_KM||{})[matrixKey];
    if(stationCode&&table&&Object.prototype.hasOwnProperty.call(table,stationCode))return Number(table[stationCode]);
    const provisionalTable=(window.LINE_ALLOWANCE_PROVISIONAL_KM||{})[matrixKey];
    return stationCode&&provisionalTable&&Object.prototype.hasOwnProperty.call(provisionalTable,stationCode)
      ? Number(provisionalTable[stationCode])
      : null;
  };
  const distanceMeta=(homeRoster,workedRoster,stationCode)=>{
    const home=designatedLineForRoster(homeRoster),worked=designatedLineForRoster(workedRoster);
    const key=home==='NORTHERN_MANDURAH'?(worked==='SOUTHERN_MANDURAH'?'NORTHERN_MANDURAH_AUBINGROVE':'NORTHERN_MANDURAH_BULLCREEK'):home;
    const kind=Object.hasOwn((window.LINE_ALLOWANCE_VALIDATED_KM||{})[key]||{},stationCode)?'validated':Object.hasOwn((window.LINE_ALLOWANCE_KM||{})[key]||{},stationCode)?'agreement':'provisional';
    return (kind==='validated'&&window.LINE_ALLOWANCE_VALIDATED_META?.[stationCode])
      ||(window.LINE_ALLOWANCE_DISTANCE_META||{})[kind]||{};
  };
  // Circular 6/2026 confirms the metropolitan rate from 1 July 2026.
  const vehicleRateForDate=date=>iso(date)>='2026-07-01'?.98:.895;

  // Known payroll rates for the current Armadale operational roster.
  // These are date-effective because allowance/loading changes do not always
  // occur on the same date as the wage-table increase.
  const payrollRatesForDate=(date,settings)=>{
    const key=iso(date);
    const configuredLoading=Number(settings.annualLeaveLoadingRate)||0;
    if(key>='2026-05-22') return {maRate:4.87,nightRate:5.77,earlyLateRate:5.77,hdRate:4.87,annualLeaveLoadingRate:key>='2026-05-19'?12.5483:configuredLoading};
    if(key>='2026-05-19') return {maRate:4.66,nightRate:5.53,earlyLateRate:5.53,hdRate:4.66,annualLeaveLoadingRate:12.5483};
    if(key>='2025-10-07') return {maRate:4.66,nightRate:5.53,earlyLateRate:5.53,hdRate:4.66,annualLeaveLoadingRate:12.6188};
    return {maRate:4.48,nightRate:5.31,earlyLateRate:5.31,hdRate:4.48,annualLeaveLoadingRate:configuredLoading||11.6045};
  };

  // Explicit leave hours/time establish the replaced shift. OFF defaults remain 8h.
  const publicHolidayHours=(row,date,settings,paidLeaveHours)=>{
    if(row.phOrdinaryDay==='no')return 8;
    if(row.phOrdinaryHours!==''&&row.phOrdinaryHours!=null)return Math.max(0,Number(row.phOrdinaryHours)||0);
    if(paidLeaveHours!=null)return paidLeaveHours;
    return 8;
  };
  const leaveHoursUsed=(row,date,settings={})=>{
    const data=window.SHIFT_DATA[row.code];
    if(!data?.leaveType)return 0;
    if(data.leaveType==='easter'&&(row.type==='Off'||date<easterSunday(date.getFullYear())))return 0;
    const key=iso(date),holiday=waPublicHolidays(date.getFullYear(),settings.customPublicHolidays).has(key);
    if(holiday&&!['easter','lsl','lwop','parental','paid-parental','unpaid-parental'].includes(data.leaveType))return 0;
    if(row.leaveHours!==''&&row.leaveHours!=null)return Math.max(0,Number(row.leaveHours)||0);
    if(row.start&&row.finish)return ((mins(row.finish)-mins(row.start)+1440)%1440)/60;
    return data.defaultHours||10;
  };

  const calculate=({days,startDate,settings})=>{
    const start=new Date(startDate+'T00:00:00');
    const holidays=holidayMapForRange(start,settings.customPublicHolidays);
    let gross=0,hours=0,reimbursements=0;const dayTotals=[];
    const breakdown={workedPay:0,annualLeavePay:0,sickLeavePay:0,easterLeavePay:0,lslPay:0,lwopPay:0,extrasPay:0,additionalHoursPay:0,publicHolidayPay:0,reimbursements:0};
    const allowanceDetails=[],reimbursementDetails=[],publicHolidayDetails=[],phBuckets=new Map();
    const rows=[],annualLeaveDetails=[],calculationWarnings=new Set(),leaveUsage={annual:0,personal:0,easter:0,longService:0},loadingHistory=new Map();
    const round=window.AnnualLeaveLoading?.round||(n=>Math.round((n+Number.EPSILON)*100)/100);
    function addAnnual(info,leaveHours){
      const date=iso(info.date),loading=window.AnnualLeaveLoading?.resolve(settings,date,info.row.leaveCommencementDate||date);
      let baseRate=settings.baseRate,rate=Math.max(payrollRatesForDate(info.date,settings).annualLeaveLoadingRate,baseRate*.20),detail;
      if(loading?.error){calculationWarnings.add(loading.error);rate=0;}
      else if(loading){
        baseRate=loading.baseRate;rate=loading.payableRate;
        if(loading.cap==null)calculationWarnings.add('Annual leave loading cap for '+loading.year+' is not verified; the 2026 cap has not been carried forward.');
        if(!loadingHistory.has(loading.year)){
          const known=Number(settings.loadingHistoryYear)===loading.year&&settings.loadingHistoryHours!==''&&settings.loadingHistoryHours!=null&&settings.loadingHistoryPaid!==''&&settings.loadingHistoryPaid!=null&&Number(settings.loadingHistoryHours)>=0&&Number(settings.loadingHistoryPaid)>=0;
          loadingHistory.set(loading.year,{hours:known?Number(settings.loadingHistoryHours):0,paid:known?Number(settings.loadingHistoryPaid):0,known});
          if(!known)calculationWarnings.add('Cumulative annual leave loading history is unavailable for '+loading.year+'; proportional rate cap applied, cumulative payroll cap not fully verified.');
        }
        detail={...loading};
      }
      const basePay=loading?round(leaveHours*baseRate):leaveHours*baseRate;
      let loadingPay=loading?round(leaveHours*rate):leaveHours*rate;
      if(loading&&!loading.error){
        const history=loadingHistory.get(loading.year);history.hours+=leaveHours;
        const cumulativeCap=window.AnnualLeaveLoading.capFor(loading.year,history.hours);
        if(cumulativeCap!=null)loadingPay=Math.min(loadingPay,Math.max(0,round(cumulativeCap-history.paid)));
        history.paid=round(history.paid+loadingPay);
      }
      const amount=basePay+loadingPay;leaveUsage.annual+=leaveHours;
      annualLeaveDetails.push({date,dayIndex:info.i,hours:leaveHours,baseRate,basePay,loadingRate:rate,loadingPay,amount,...(detail||{}),rounding:'one payment line per leave date'});
      return amount;
    }

    days.forEach((row,i)=>{
      const date=addDays(start,i),data=window.SHIFT_DATA[row.code];let st=row.start,fn=row.finish;
      if(data&&(!st||!fn))[st,fn]=data.times[dayGroup(date.getDay())];
      const duration=data&&st&&fn?((mins(fn)-mins(st)+1440)%1440||1440):0;
      rows.push({row,i,date,data,st,fn,duration});
    });

    const addPhWork=(segment,rowInfo,isAdditional,effectiveBase)=>{
      const key=iso(segment.date),holiday=holidays.get(key);if(!holiday)return false;
      const bucket=phBuckets.get(key)||{date:key,name:holiday,hours:0,cashHours:0,lieuHours:0,items:[]};
      const h=segment.minutes/60,benefit=rowInfo.row.phBenefit||'lieu';bucket.hours+=h;
      if(benefit==='lieu')bucket.lieuHours+=h;else bucket.cashHours+=h;
      bucket.items.push({dayIndex:rowInfo.i,code:rowInfo.row.code,hours:h,benefit,isAdditional,effectiveBase});phBuckets.set(key,bucket);return true;
    };

    rows.forEach(info=>{
      const {row,i,date,data,st,fn,duration}=info;let dayGross=0,dayHours=0,baseComponent=0,extras=0,additionalPay=0;
      const dayHoliday=holidays.get(iso(date));
      if(data&&data.leaveType){
        const defaultLeaveHours=duration/60;
        let leaveHours=row.leaveHours===''||row.leaveHours==null?defaultLeaveHours:Math.max(0,Number(row.leaveHours)||0);
        if(data.leaveType==='easter'){
          // ADL records use of an approved entitlement under clause 6.2.
          const easterHours=leaveHoursUsed(row,date,settings);
          const amount=round(easterHours*settings.baseRate);
          dayGross+=amount;dayHours+=easterHours;breakdown.easterLeavePay+=amount;
          leaveUsage.easter+=easterHours;
          if(row.type!=='Off'&&date<easterSunday(date.getFullYear())){
            calculationWarnings.add('Easter Sunday additional leave cannot be taken before it accrues in the calendar year.');
          }
        }else if(dayHoliday&&!['lsl','lwop','parental','paid-parental','unpaid-parental'].includes(data.leaveType)){
          const phHours=publicHolidayHours(row,date,settings,leaveHours+(data.leaveType==='sick'?Math.max(0,Number(row.annualLeaveHours)||0):0));
          const amount=round(phHours*settings.baseRate);dayGross+=amount;dayHours+=phHours;breakdown.publicHolidayPay+=amount;
          publicHolidayDetails.push({date:iso(date),name:dayHoliday,type:'Public holiday during paid leave',hours:phHours,rate:settings.baseRate,amount,dayIndex:i});
        }else if(data.leaveType==='annual'){
          const amount=addAnnual(info,leaveHours);dayGross+=amount;dayHours+=leaveHours;breakdown.annualLeavePay+=amount;
        }else if(data.leaveType==='sick'){
          // Mixed leave fields are additive: leaveHours is personal leave; annualLeaveHours is extra annual leave.
          const sickPart=Math.max(0,leaveHours);
          const annualPart=Math.max(0,Number(row.annualLeaveHours)||0);
          leaveUsage.personal+=sickPart;
          const sickAmount=sickPart*settings.baseRate;
          dayGross+=sickAmount;dayHours+=sickPart;breakdown.sickLeavePay+=sickAmount;
          if(annualPart>0){
            const annualAmount=addAnnual(info,annualPart);
            dayGross+=annualAmount;dayHours+=annualPart;breakdown.annualLeavePay+=annualAmount;
          }
        }else if(data.leaveType==='lsl'){
          leaveUsage.longService+=leaveHours;
          const amount=leaveHours*settings.baseRate;dayGross+=amount;dayHours+=leaveHours;breakdown.lslPay+=amount;
        }else breakdown.lwopPay+=0;
      }else if(data&&st&&fn&&row.type!=='Off'){
        const eligibleTraining=data.training&&String(settings.classification||settings.employmentRole||'').toUpperCase()!=='TRAINEE';
        if(row.hd&&!row.actingSupervisor){
          calculationWarnings.add('Standard higher duties use a fixed estimate. Confirm the allocated higher classification and rate under clause 2.9.');
        }
        const effectiveBase=settings.baseRate+(row.hd?payrollRatesForDate(date,settings).hdRate:0);
        const actualStartMin=mins(st);
        const actualDuration=duration;
        const actualFinishAbs=actualStartMin+actualDuration;

        if(row.type==='Picked-up OT'){
          const segments=splitInterval(date,actualStartMin,actualDuration);
          const shiftDate=iso(date);
          const overrideDate=settings.supervisorRateEffective;
          const overrideRate=Number(settings.supervisorRate);
          const supervisorRate=overrideDate&&shiftDate>=overrideDate&&overrideRate>0
            ?overrideRate:shiftDate>='2026-10-12'?50.89:0;
          const estimated=row.actingSupervisor&&supervisorRate>0&&actualDuration<=600&&segments.every(({date})=>
            date.getDay()!==0&&date.getDay()!==6&&!holidays.has(iso(date)));
          if(row.actingSupervisor){
            calculationWarnings.add(estimated
              ?'Acting-supervisor overtime uses a payslip-based estimate.'
              :'The provisional Acting Transit Supervisor tiers require an effective rate and a shift of up to 10 hours outside weekends and public holidays. Standard overtime rates were used.');
          }
          if(estimated){
            const workHours=actualDuration/60;
            additionalPay=round(supervisorRate*1.5*Math.min(3,workHours))+
              round(supervisorRate*2*Math.max(0,workHours-3));
            dayHours+=workHours;dayGross+=additionalPay;
          }else segments.forEach(seg=>{
            const h=seg.minutes/60;dayHours+=h;
            if(addPhWork(seg,info,true,effectiveBase))return;
            const mult=otMultiplierForDate(seg.date,settings);
            const amount=h*effectiveBase*mult;additionalPay+=amount;dayGross+=amount;
          });
          breakdown.additionalHoursPay+=additionalPay;
        }else{
          const hasBookOff=Number(row.bookOffHours)>0&&['annual','sick'].includes(row.bookOffLeaveType);
          const customRoster=data.training||data.admin;
          const nominal=(hasBookOff||customRoster)&&row.scheduledStart&&row.scheduledFinish
            ?[row.scheduledStart,row.scheduledFinish]:data.times[dayGroup(date.getDay())]||[st,fn];
          const nominalStartMin=mins(nominal[0]);
          const nominalDuration=((mins(nominal[1])-nominalStartMin+1440)%1440||1440);
          const nominalFinishAbs=nominalStartMin+nominalDuration;

          // Backward compatibility with 1.0.3/manual OT values:
          // use them only when the actual entered time hasn't already moved beyond the rostered boundary.
          let effectiveActualStart=actualStartMin;
          let effectiveActualFinish=actualFinishAbs;
          const legacyEarly=Math.max(0,Number(row.earlyStartHours)||0)*60;
          const legacyExt=Math.max(0,Number(row.additionalHours)||0)*60;
          if(legacyEarly>0&&effectiveActualStart>=nominalStartMin)effectiveActualStart-=legacyEarly;
          if(legacyExt>0&&effectiveActualFinish<=nominalFinishAbs)effectiveActualFinish+=legacyExt;

          // Align an after-midnight actual start with the logical roster day.
          if(effectiveActualStart<nominalStartMin-720){
            effectiveActualStart+=1440;
            effectiveActualFinish+=1440;
          }

          const ordinaryStart=Math.max(effectiveActualStart,nominalStartMin);
          const ordinaryFinish=Math.min(effectiveActualFinish,nominalFinishAbs);
          if(hasBookOff){
            const workedScheduledMinutes=Math.max(0,ordinaryFinish-ordinaryStart);
            const leaveHours=Math.min(Number(row.bookOffHours),(nominalDuration-workedScheduledMinutes)/60);
            if(leaveHours>0){
              const holidayWork=splitInterval(date,effectiveActualStart,effectiveActualFinish-effectiveActualStart)
                .some(seg=>holidays.has(iso(seg.date)));
              if(dayHoliday||holidayWork){
                calculationWarnings.add('Review partial book-off on a shift touching a public holiday. Book-off pay is excluded from this estimate.');
              }else if(row.bookOffLeaveType==='annual'){
                const amount=addAnnual(info,leaveHours);
                dayGross+=amount;dayHours+=leaveHours;breakdown.annualLeavePay+=amount;
              }else{
                const amount=round(leaveHours*settings.baseRate);
                dayGross+=amount;dayHours+=leaveHours;breakdown.sickLeavePay+=amount;leaveUsage.personal+=leaveHours;
              }
            }
          }
          let nonPhHours=0,allowanceHours=0;

          if(ordinaryFinish>ordinaryStart){
            const shiftType=data.standby?'station':operationalShiftType(row.code);
            const hasBuiltInForcedOt=!customRoster&&(date.getDay()===5||date.getDay()===6) && (shiftType==='station'||shiftType==='delta');
            const forcedStart=hasBuiltInForcedOt?Math.max(nominalStartMin,nominalFinishAbs-60):nominalFinishAbs;
            const regularFinish=Math.min(ordinaryFinish,forcedStart);

            if(regularFinish>ordinaryStart){
              splitInterval(date,ordinaryStart,regularFinish-ordinaryStart).forEach(seg=>{
                const h=seg.minutes/60;dayHours+=h;
                if(addPhWork(seg,info,false,effectiveBase))return;
                nonPhHours+=h;
                const dow=seg.date.getDay();if(dow>=1&&dow<=5)allowanceHours+=h;
                const mult=dow===6?settings.satMult:dow===0?settings.sunMult:settings.wdMult;
                const amount=h*effectiveBase*mult;baseComponent+=amount;dayGross+=amount;
              });
            }

            const forcedActualStart=Math.max(ordinaryStart,forcedStart);
            if(hasBuiltInForcedOt && ordinaryFinish>forcedActualStart){
              splitInterval(date,forcedActualStart,ordinaryFinish-forcedActualStart).forEach(seg=>{
                const h=seg.minutes/60;dayHours+=h;
                if(addPhWork(seg,info,true,effectiveBase))return;
                const amount=h*effectiveBase*otMultiplierForDate(seg.date,settings);
                additionalPay+=amount;dayGross+=amount;
              });
            }
            breakdown.workedPay+=baseComponent;
          }

          // Time before the rostered start is OT/additional hours.
          const earlyFinish=Math.min(effectiveActualFinish,nominalStartMin);
          if(effectiveActualStart<earlyFinish){
            splitInterval(date,effectiveActualStart,earlyFinish-effectiveActualStart).forEach(seg=>{
              const h=seg.minutes/60;dayHours+=h;
              if(addPhWork(seg,info,true,effectiveBase))return;
              const mult=otMultiplierForDate(seg.date,settings);
              const amount=h*effectiveBase*mult;additionalPay+=amount;dayGross+=amount;
            });
          }

          // Time after the rostered finish is OT/additional hours.
          const extStart=Math.max(nominalFinishAbs,effectiveActualStart);
          if(effectiveActualFinish>extStart){
            splitInterval(date,extStart,effectiveActualFinish-extStart).forEach(seg=>{
              const h=seg.minutes/60;dayHours+=h;
              if(addPhWork(seg,info,true,effectiveBase))return;
              const mult=otMultiplierForDate(seg.date,settings);
              const amount=h*effectiveBase*mult;additionalPay+=amount;dayGross+=amount;
            });
          }
          breakdown.additionalHoursPay+=additionalPay;

          if(nonPhHours>0){
            const nominalStart=mins(nominal[0]);
            let allowance=data.allowance;
            if(data.admin||eligibleTraining){
              if(nominalStart>=1080||nominalStart<240)allowance='Night';
              else if(nominalStart<=330||nominalFinishAbs>=1110)allowance='Morn/Aft';
            }
            if(eligibleTraining&&allowanceHours>0){
              const amount=round(allowanceHours*settings.baseRate*15/100);
              extras+=amount;
              allowanceDetails.push({type:'Supplementary training penalty',date:iso(date),dayIndex:i,code:row.code,hours:allowanceHours,amount});
            }
            if(allowance==='Morn/Aft'&&allowanceHours>0){
              const payableAllowanceHours=customRoster?allowanceHours:Math.ceil(allowanceHours-1e-9);
              const morning=customRoster?nominalStart<=330:nominalStart<720;
              const amount=payableAllowanceHours*payrollRatesForDate(date,settings).maRate;extras+=amount;allowanceDetails.push({type:morning?'Morning allowance':'Afternoon allowance',date:iso(date),dayIndex:i,code:row.code,hours:payableAllowanceHours,amount});
            }
            if(allowance==='Night'&&allowanceHours>0){
              const amount=allowanceHours*payrollRatesForDate(date,settings).nightRate;extras+=amount;allowanceDetails.push({type:'Night allowance',date:iso(date),dayIndex:i,code:row.code,hours:allowanceHours,amount});
            }
            const finishDate=addDays(date,mins(nominal[1])<=mins(nominal[0])?1:0);
            const rosterStartIsWeekday=date.getDay()>=1&&date.getDay()<=5;
            const qualifyingEndpoint=rosterStartIsWeekday&&((mins(nominal[0])>=61&&mins(nominal[0])<=239)||(mins(nominal[1])>=61&&mins(nominal[1])<=239&&finishDate.getDay()>=1&&finishDate.getDay()<=5));
            if(qualifyingEndpoint&&(!data.training||eligibleTraining)){
              const amount=payrollRatesForDate(date,settings).earlyLateRate;extras+=amount;allowanceDetails.push({type:'Early/late shift allowance',date:iso(date),dayIndex:i,code:row.code,hours:1,amount});
            }
            dayGross+=extras;breakdown.extrasPay+=extras;
          }
        }

        // Other Line Allowance applies to both ordinary and Picked-up OT shifts.
        // The mutually exchanged / cost-neutral case is the explicit exception.
        const explicitOffline=Boolean(row.offlineShiftCode);
        const workedRoster=data.admin||data.standby?data.line:(explicitOffline&&(!row.workedRosterLine||row.workedRosterLine===settings.homeLine))
          ? data.line
          : (row.workedRosterLine||data.line);
        const isOffline=Boolean(explicitOffline||row.offline||(workedRoster&&workedRoster!==settings.homeLine));
        if(eligibleTraining){
          const enteredKm=row.verifiedTrainingKm;
          const override=enteredKm!=null&&enteredKm!==''&&Number.isFinite(Number(enteredKm))&&Number(enteredKm)>=0;
          const home=designatedLineForRoster(settings.homeLine);
          const distance=override?Number(enteredKm):data.training[home];
          const travelPay=settings.baseRate;
          extras+=travelPay;
          dayGross+=travelPay;
          breakdown.extrasPay+=travelPay;
          allowanceDetails.push({type:'Training travel allowance',date:iso(date),dayIndex:i,code:row.code,hours:1,amount:travelPay,distanceMissing:distance==null});
          if(distance==null){
            calculationWarnings.add('Training mileage distance is unavailable for '+row.code+' from the selected home line.');
          }else{
            const rate=vehicleRateForDate(date),amount=round(distance*rate);
            reimbursements+=amount;
            breakdown.reimbursements+=amount;
            reimbursementDetails.push({type:'Training kilometre reimbursement',date:iso(date),dayIndex:i,code:row.code,amount,distance,rate,
              distanceMeta:{status:override?'Entered verified payroll distance':'Agreement Schedule 2'}});
          }
        }else if(!data.training&&isOffline&&row.offlineReason!=='cost-neutral'&&data.line!=='LEAVE'){
          const homeDesignated=designatedLineForRoster(settings.homeLine);
          const workedDesignated=designatedLineForRoster(workedRoster);
          if(homeDesignated&&workedDesignated&&homeDesignated!==workedDesignated){
            const stationCode=data.stationCode||(window.SHIFT_STATION_CODE_BY_NAME||{})[data.name]||null;
            const distance=lineAllowanceDistance(settings.homeLine,workedRoster,stationCode);
            if(stationCode==='EP'&&distance==null){
              calculationWarnings.add('CMR mileage to East Perth Station is unverified for the selected home line.');
            }
            const travelPay=settings.baseRate;
            extras+=travelPay;
            dayGross+=travelPay;
            breakdown.extrasPay+=travelPay;
            allowanceDetails.push({type:'Other line allowance',date:iso(date),dayIndex:i,code:row.code,hours:1,amount:travelPay,travelPay,distanceMissing:distance==null,workedRosterLine:workedRoster});
            if(distance!=null){
              const rate=vehicleRateForDate(date);
              const mileage=distance*rate;
              reimbursements+=mileage;
              breakdown.reimbursements+=mileage;
              reimbursementDetails.push({type:'Kilometre reimbursement',date:iso(date),dayIndex:i,code:row.code,amount:mileage,distance,rate,distanceMeta:distanceMeta(settings.homeLine,workedRoster,data.stationCode),workedRosterLine:workedRoster});
            }
          }
        }
      }

      rows[i].prePhGross=dayGross;rows[i].dayHours=dayHours;rows[i].additionalPay=additionalPay;
    });

    // Work crossing midnight counts on the holiday even when its roster row is Off.
    rows.forEach(info=>{
      const {row,i,date,data}=info;
      const dateKey=iso(date),dayHoliday=holidays.get(dateKey);
      if(data||!dayHoliday||phBuckets.has(dateKey))return;
      const phHours=publicHolidayHours(row,date,settings);
      const amount=round(phHours*settings.baseRate);
      info.prePhGross+=amount;info.dayHours+=phHours;breakdown.publicHolidayPay+=amount;
      publicHolidayDetails.push({date:dateKey,name:dayHoliday,type:'Public holiday not worked',hours:phHours,rate:settings.baseRate,amount,dayIndex:i});
    });

    phBuckets.forEach(bucket=>{
      const cashItems=bucket.items.filter(x=>x.benefit!=='lieu'),lieuItems=bucket.items.filter(x=>x.benefit==='lieu');
      let amount=0,leaveCredit=0;
      const conflictingElection=cashItems.length>0&&lieuItems.length>0;
      if(conflictingElection){
        calculationWarnings.add(bucket.date+' '+bucket.name+' has both cash and leave-in-lieu selections. Confirm the election for the holiday. The estimate includes worked holiday pay only.');
        amount=bucket.items.reduce((sum,item)=>sum+item.hours*item.effectiveBase*1.5,0);
      }else if(cashItems.length){
        const workedComponent=cashItems.reduce((s,x)=>s+x.hours*x.effectiveBase*1.5,0);
        const cashHours=cashItems.reduce((s,x)=>s+x.hours,0),base= cashItems[0].effectiveBase;
        const additionalComponent=Math.max(cashHours,8)*base;amount+=workedComponent+additionalComponent;
      }else if(lieuItems.length){
        amount+=lieuItems.reduce((s,x)=>s+x.hours*x.effectiveBase*1.5,0);leaveCredit=Math.max(lieuItems.reduce((s,x)=>s+x.hours,0),8);
      }
      breakdown.publicHolidayPay+=amount;
      publicHolidayDetails.push({date:bucket.date,name:bucket.name,type:conflictingElection?'Worked – election unresolved':leaveCredit?'Worked – leave in lieu':'Worked – cash payment',hours:bucket.hours,amount,leaveCredit});
      const shares=bucket.items.reduce((m,x)=>(m[x.dayIndex]=(m[x.dayIndex]||0)+x.hours,m),{}),total=bucket.hours||1;
      Object.entries(shares).forEach(([idx,h])=>{rows[idx].prePhGross+=amount*(h/total)});
    });

    rows.forEach((info,i)=>{const dayGross=info.prePhGross||0;gross+=dayGross;hours+=info.dayHours||0;dayTotals.push({gross:dayGross,hours:info.dayHours||0,start:info.st||'',finish:info.fn||'',additionalPay:info.additionalPay||0,holidayName:holidays.get(iso(info.date))||''})});
    const paymentDate=iso(paydayFor(startDate));
    const mileagePayg=mileageForWithholding(reimbursementDetails,reimbursements,settings,paymentDate,calculationWarnings);
    const ordinaryAfterPreTax=Math.max(0,gross-settings.lease-settings.gesb);
    const taxable=ordinaryAfterPreTax+mileagePayg.amount;
    const tax=withholding(taxable,settings,paymentDate),net=ordinaryAfterPreTax-tax-settings.postTax+reimbursements;
    const deductions={salaryPackaging:Number(settings.lease)||0,superPreTax:Number(settings.gesb)||0,postTax:Number(settings.postTax)||0};
    if(paymentDate<'2024-07-01'&&taxable)calculationWarnings.add('Historical PAYG before July 2024 is an annualised estimate.');
    return {annualLeaveDetails,leaveUsage,calculationWarnings:[...calculationWarnings],deductions,gross,taxable,tax,hours,net,reimbursements,mileagePayg,netHourly:hours?net/hours:0,dayTotals,breakdown,allowanceDetails,reimbursementDetails,publicHolidayDetails};
  };
  return {calculate,paydayFor,dayGroup,waPublicHolidays,publicHolidayHours,leaveHoursUsed};
})();
