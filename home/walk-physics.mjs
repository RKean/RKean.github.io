import {colliders, floors} from './walk-colliders.mjs';
export const step = 1/120;
const radius = .17;
const feetInset = .07;
export const points = {
  overview: [7.71,-3.24, .015],
  plan: [7.71,-3.24, .015],
  living: [7.64,-7.55, .13],
  kitchen: [7.35,-1.63, 1.1],
  bedroom: [1.47,-6.65, .03],
};
export function groundAt(x,z) {
  let h = -Infinity;
  for (const [lx,lz,hx,hz,y] of floors) {
    if (x >= lx-.095 && x <= hx+.095 && z >= lz-.095 && z <= hz+.095) h = Math.max(y,h);
  }
  return h;
}
function limitAxis(p, change, axis) {
  const a=axis==='x' ? 0 : 2, b=a===0 ? 2 : 0;
  const alt=a===0 ? p.z : p.x;
  const old=p[axis];
  let next=old+change;
  for (const box of colliders) {
    if (p.y+feetInset>=box[4] || p.y+1.67<=box[1]) continue;
    const gap=alt<box[b] ? box[b]-alt : alt>box[b+3] ? alt-box[b+3] : 0;
    if (gap>=radius) continue;
    const tangent=Math.sqrt(radius*radius-gap*gap);
    const near=box[a]-tangent, far=box[a+3]+tangent;
    if (change>0 && old<=near+.0001 && next>near) next=Math.min(next,near);
    if (change<0 && old>=far-.0001 && next<far) next=Math.max(next,far);
  }
  p[axis]=next;
  if (Math.abs(next-old-change)>1e-5) p[axis==='x' ? 'vx':'vz']=0;
}
export function spawn(p,key='overview') {
  const [x,z,yaw]=points[key]??points.overview;
  Object.assign(p,{x,y:Math.max(0,groundAt(x,z)),z,vx:0,vy:0,vz:0,onFloor:true});
  return yaw;
}
export function advance(p,dx,dz,speed,jump) {
  const blend=1-Math.exp(-step*(p.onFloor ? 15 : 6));
  p.vx+=(dx*speed-p.vx)*blend; p.vz+=(dz*speed-p.vz)*blend;
  if(jump && p.onFloor) {p.vy=2.75; p.onFloor=false;}
  p.vy-=9.81*step;
  limitAxis(p,p.vx*step,'x'); limitAxis(p,p.vz*step,'z');
  let floor=groundAt(p.x,p.z);
  // Low furniture is solid on approach, and can support the player if reached during a jump.
  for(const [lx,ly,lz,hx,hy,hz] of colliders) {
    if(p.x>lx && p.x<hx && p.z>lz && p.z<hz && hy<=p.y+.04 && hy>floor) floor=hy;
    if(p.vy>0 && p.x>lx-radius && p.x<hx+radius && p.z>lz-radius && p.z<hz+radius && p.y+1.67<=ly && p.y+1.67+p.vy*step>ly) p.vy=0;
  }
  const y=p.y+p.vy*step;
  p.onFloor=p.vy<=0 && y<=floor && p.y>=floor-.10;
  if(p.onFloor){p.y=floor; p.vy=0;}else p.y=y;
  if(p.y<-.68) spawn(p);
}
