const steps=[.01,.02,.05,.1,.2,.5,1,2,5,10,20,50,100,200,500];
const nice=value=>steps.find(x=>x>=value)||1000;
const number=value=>Number(value.toFixed(2));
export function fieldReticle({diameter:d,fov,distanceM,flightTimeS=1,windCoupling=.23,driftM=0,dropM=0,assist=false,unit='m'}) {
  const mid=d/2,projection=d/(2*Math.tan(fov/2)),pxPerMil=projection*.001,pxPerMetre=projection/distanceM;
  const milStep=nice(7/pxPerMil),milLabelStep=nice(27/pxPerMil),metreStep=nice(33/pxPerMetre);
  let marks='';
  for(let n=milStep;n<=Math.min(30,d*.41/pxPerMil)+.0001;n+=milStep){
    const p=n*pxPerMil,major=Math.abs(n/milLabelStep-Math.round(n/milLabelStep))<.001,h=major?7:4;
    for(const sign of [-1,1])marks+=`<path d="M${mid+sign*p} ${mid-h}v${h*2}M${mid-h} ${mid+sign*p}h${h*2}"/>`;
    if(major){for(const sign of [-1,1])marks+=`<text x="${mid+sign*p}" y="${mid-12}" text-anchor="middle">${number(n)}</text>`;if(p<d*.27)marks+=`<text x="${mid+12}" y="${mid+p+3}">${number(n)}</text>`;}
  }
  const meterY=mid+d*.225,meterSpan=Math.min(5*metreStep*pxPerMetre,d*.32);
  let meter=`<path d="M${mid-meterSpan} ${meterY}H${mid+meterSpan}"/>`;
  for(let i=-5;i<=5;i++){const p=i*metreStep*pxPerMetre;if(Math.abs(p)>d*.32)continue;meter+=`<path d="M${mid+p} ${meterY-3}v6"/>`;if(i)meter+=`<text x="${mid+p}" y="${meterY+14}" text-anchor="middle">${i<0?'−':'+'}${number(Math.abs(i)*metreStep)}</text>`;}
  meter+=`<text x="${mid}" y="${meterY+29}" text-anchor="middle">${number(metreStep)} ${unit} · ${Math.round(distanceM)} ${unit}</text>`;
  const perWind=.5*windCoupling*flightTimeS*flightTimeS*pxPerMetre,windStep=nice(30/Math.max(.0001,perWind));let wind='';
  if(d>=280&&windStep<=10){const y=mid+d*.36;for(let i=-3;i<=3;i++){if(!i)continue;const p=i*windStep*perWind;if(Math.abs(p)>d*.27)continue;wind+=`<path d="M${mid+p} ${y-4}v8"/><text x="${mid+p}" y="${y+15}" text-anchor="middle">${number(Math.abs(i)*windStep)}</text>`;}wind+=`<text x="${mid}" y="${y+15}" text-anchor="middle">${unit}/s</text>`;}
  const x=mid+driftM*pxPerMetre,y=mid+dropM*pxPerMetre,ghost=assist&&Math.hypot(x-mid,y-mid)<d*.4?`<circle class="impact-ghost" cx="${x}" cy="${y}" r="5"/>`:'';
  const svg=`<g class="field-angular-marks">${marks}<path class="central-chevron" d="M${mid-5} ${mid+6}L${mid} ${mid-1}l5 7"/></g><g class="field-metre-marks">${meter}</g><g class="field-wind-marks">${wind}</g>${ghost}<text class="field-scale-title" x="${mid}" y="${d*.17}" text-anchor="middle">MIL · ${Math.round(distanceM)} ${unit}</text>`;
  return {svg,pxPerMil,pxPerMetre,metreStep,windStep,windMetersPerSecondToPixels:perWind};
}
