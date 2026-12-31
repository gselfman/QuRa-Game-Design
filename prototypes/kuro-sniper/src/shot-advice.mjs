const words={
 ru:['Левее','Правее','Выше','Ниже','Точно в центр. Сохраняйте поправку.','По предыдущему выстрелу','Найдите блик и дождитесь появления цели.','Берегите курочку — цель под платформой.','м','см'],
 en:['Left','Right','Higher','Lower','Bullseye. Keep that correction.','Based on the previous shot','Find a glint and wait for the target to appear.','Keep the hen safe — aim below the platform.','m','cm'],
 es:['Izquierda','Derecha','Más alto','Más bajo','En el centro. Mantén la corrección.','Según el disparo anterior','Busca un destello y espera a que aparezca el blanco.','Cuida a la gallina: apunta bajo la plataforma.','m','cm'],
 pt:['Esquerda','Direita','Mais alto','Mais baixo','No centro. Mantenha a correção.','Com base no tiro anterior','Procure um reflexo e espere o alvo aparecer.','Proteja a galinha: mire abaixo da plataforma.','m','cm'],
 de:['Links','Rechts','Höher','Tiefer','Volltreffer. Korrektur beibehalten.','Nach dem letzten Schuss','Suche einen Reflex und warte, bis das Ziel erscheint.','Schone das Huhn: Ziele unter die Plattform.','m','cm'],
 fr:['À gauche','À droite','Plus haut','Plus bas','Dans le mille. Garde cette correction.','D’après le tir précédent','Repère un reflet et attends que la cible apparaisse.','Protège la poule : vise sous la plateforme.','m','cm'],
 zh:['向左','向右','向上','向下','正中靶心，保持修正。','根据上一次射击','寻找镜片反光，等待目标出现。','保护母鸡，请瞄准平台下方的靶子。','米','厘米'],
};
export function shotAdvice(record,locale='en') {
  if(!record)return '';const l=words[locale]||words.en;
  if(record.result?.kind==='hen')return l[7];
  if(record.result?.center)return l[4];
  const d=record.debrief;if(!d)return l[6];
  const number=v=>Number(v.toFixed(v<.1?2:1));
  const unit=v=>Math.abs(v)<1?`${number(Math.abs(v)*100)} ${l[9]}`:`${number(Math.abs(v))} ${l[8]}`;
  const parts=[];if(Math.abs(d.correctionX)>.01)parts.push(`${d.correctionX<0?l[0]:l[1]} ${unit(d.correctionX)}`);if(Math.abs(d.correctionY)>.01)parts.push(`${d.correctionY>0?l[2]:l[3]} ${unit(d.correctionY)}`);
  return parts.length?`${l[5]}: ${parts.join(' · ')}`:l[4];
}
