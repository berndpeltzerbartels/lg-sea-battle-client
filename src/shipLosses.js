// Words for a lost ship, from the server's ship-loss report (GameSnapshot.shipLosses). People are named,
// never their ships: a person's success or loss belongs to them. The kill feed has room for one name per
// side; the message aboard the lost ship names captain and gunner.

const weaponLabels = {
  torpedo: "Torpedo", bomb: "Bomben", "depth-charge": "Wasserbombe", cannon: "Kanone", flak: "Flak",
  ram: "Rammen", wreck: "sinkendes Schiff"
};

export function lossWeaponLabel(loss) {
  return weaponLabels[loss?.weapon] ?? "unbekannt";
}

function aliasFromPlayerId(playerId) {
  const match = String(playerId ?? "").match(/^player-([A-Z0-9]{1,5})-/i);
  return match ? match[1].toUpperCase() : "";
}

/** A person as the player list names them: alias (Kennung) for the feed, name for the message. */
function person(people, playerId) {
  if (!playerId) return null;
  const known = people?.get?.(playerId);
  const alias = known?.alias || aliasFromPlayerId(playerId) || "?";
  return { alias, name: known?.name && known.name !== "-" ? known.name : alias };
}

/** One name per side for the kill feed: the captain, else the person who fired, else the ship. */
export function lossFeedLabels(loss, people) {
  const targetPerson = person(people, loss.captainId ?? loss.crew?.[0]);
  const sourcePerson = person(people, loss.causeCaptainId ?? loss.shooterId);
  return {
    targetLabel: targetPerson?.alias ?? loss.designation ?? "?",
    sourceLabel: sourcePerson?.alias ?? loss.causeDesignation ?? "?",
    weaponLabel: lossWeaponLabel(loss)
  };
}

/** The message aboard the lost ship: by what, from which ship, and the people there. */
export function lossMessage(loss, people) {
  const captain = person(people, loss.causeCaptainId);
  const shooter = loss.shooterId && loss.shooterId !== loss.causeCaptainId ? person(people, loss.shooterId) : null;
  const names = [captain && `Kapitän ${captain.name}`, shooter && `Schütze ${shooter.name}`].filter(Boolean);
  const from = [loss.causeDesignation, names.length ? `(${names.join(", ")})` : null].filter(Boolean).join(" ");
  if (!loss.weapon) return "Untergegangen";
  if (loss.weapon === "wreck") return from ? `Vom sinkenden Schiff ${from} mitgerissen` : "Von einem sinkenden Schiff mitgerissen";
  if (loss.causeShipId && loss.causeShipId === loss.shipId) return `Durch ${lossWeaponLabel(loss)} des eigenen Schiffs versenkt`;
  if (loss.weapon === "ram") return `Gerammt von ${from || "unbekannt"}`;
  return `Abgeschossen durch ${lossWeaponLabel(loss)} von ${from || "unbekannt"}`;
}
