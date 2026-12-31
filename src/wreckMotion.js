// Parameters originate in ShipWreckSnapshot; elapsed-time motion matches WreckPhysics.java.
export function wreckPose(wreck, age) {
  const ship=wreck.ship;
  const duration=Number.isFinite(wreck.sinkSeconds)&&wreck.sinkSeconds>0?wreck.sinkSeconds:19;
  const depth=Number.isFinite(wreck.sinkDepth)?wreck.sinkDepth:39.05;
  age=Math.max(0,age);
  const t=Math.max(0,Math.min(1,age/duration));
  const ease=t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;
  const submerged=ship.vehicleType==='submarine'&&ship.y<-.88;
  const side=Number.isFinite(wreck.sinkSide)?wreck.sinkSide:1;
  // A shot-up freighter starts from its list and trim instead of upright (hullTilt: heel, trim in degrees).
  const tilt=ship.vehicleType==='freighter'&&Array.isArray(ship.hullTilt)?ship.hullTilt:null;
  const startRoll=tilt?Math.abs(tilt[0])*Math.PI/180:.12, startPitch=tilt?tilt[1]*Math.PI/180:0;
  return {x:ship.x,y:(ship.vehicleType==='torpedo-boat'?-.6:ship.y)-ease*depth,z:ship.z,
    pitch:submerged?0:startPitch-.28*ease,yaw:ship.heading,roll:submerged?0:side*(startRoll+(1.57-startRoll)*ease),finished:age>=duration};
}
