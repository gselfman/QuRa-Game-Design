import { getLocale } from './i18n';

const copy = {
  ru: ['Дыхание и сердцебиение','Отдельная громкость звуков игрока','Выйдите из укрытия для выстрела','Наблюдение из укрытия · C — выйти','Ищите блики оптики','Перезаряжаем…','КРАСКА ЛЕТИТ — В УКРЫТИЕ!','ПРОТИВНИК ЦЕЛИТСЯ','слева','справа','впереди'],
  en: ['Breathing & heartbeat','Separate player sound volume','Leave cover before firing','Observing from cover · release C to emerge','Look for scope glints','Reloading…','INCOMING PAINT — TAKE COVER!','ENEMY AIMING','left','right','ahead'],
  es: ['Respiración y latidos','Volumen separado del jugador','Sal de la cobertura para disparar','Observa a cubierto · suelta C para salir','Busca reflejos de las miras','Recargando…','¡PINTURA EN CAMINO — CÚBRETE!','ENEMIGO APUNTANDO','izquierda','derecha','de frente'],
  pt: ['Respiração e batimentos','Volume separado dos sons do jogador','Saia da cobertura para atirar','Observe protegido · solte C para sair','Procure reflexos das lunetas','Recarregando…','TINTA A CAMINHO — PROTEJA-SE!','INIMIGO MIRANDO','esquerda','direita','à frente'],
  de: ['Atmung und Herzschlag','Eigene Lautstärke für Spielergeräusche','Verlasse zum Schießen die Deckung','Aus der Deckung beobachten · C loslassen','Achte auf Zielfernrohrreflexe','Nachladen…','FARBE IM ANFLUG — IN DECKUNG!','GEGNER ZIELT','links','rechts','vorn'],
  fr: ['Respiration et battements','Volume séparé des sons du joueur','Sors de ta couverture pour tirer','Observe à couvert · relâche C pour sortir','Repère les reflets des lunettes','Rechargement…','PEINTURE EN APPROCHE — À COUVERT !','ENNEMI EN VISÉE','à gauche','à droite','devant'],
  zh: ['呼吸与心跳','单独调整玩家声音音量','离开掩体后才能射击','在掩体内观察 · 松开 C 探身','寻找瞄准镜反光','正在装填…','彩弹来袭，快躲进掩体！','敌人正在瞄准','左侧','右侧','前方'],
};
export function fieldText(index: number) { return (copy[getLocale()] || copy.en)[index]; }
export function threatText(core: any, yaw: number) {
  if(core.incoming.length) return fieldText(6);
  if(core.reloadRemaining > 0) return fieldText(5);
  if(core.covered) return fieldText(3);
  const threat=core.paintThreat;
  if(!threat) return fieldText(4);
  const side=Math.atan2(threat.sourceX, Math.max(1,threat.sourceZ))-yaw;
  const direction=fieldText(Math.abs(side)<.018 ? 10 : side<0 ? 8 : 9);
  return `${fieldText(7)} · ${direction} · ${Math.max(0,threat.remaining).toFixed(1)} s`;
}
