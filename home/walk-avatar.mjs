import * as T from 'three';
export function avatar() {
  const root=new T.Group(), body=new T.Group();
  root.add(body);
  const m=(color,roughness=.72)=>new T.MeshStandardMaterial({color,roughness});
  const jacket=m('#34645d'), cuff=m('#214640'), denim=m('#283746'), shoe=m('#342e2a'), sole=m('#e9d9bd'), skin=m('#ae7958'), hair=m('#271e1a');
  const orb=new T.SphereGeometry(1,16,12);
  const cap=new T.CapsuleGeometry(1,1,5,12);
  function piece(parent,geo,mat,x,y,z,sx,sy,sz){
    const o=new T.Mesh(geo,mat);o.position.set(x,y,z);o.scale.set(sx,sy,sz);o.castShadow=true;o.receiveShadow=true;parent.add(o);return o;
  }
  const ball=(...a)=>piece(a[0],orb,...a.slice(1));
  const tube=(...a)=>piece(a[0],cap,...a.slice(1));
  const hinge=(parent,x,y,z)=>{const g=new T.Group();parent.add(g);g.position.set(x,y,z);return g;};
  ball(body,denim,0,.83,0,.163,.13,.105);
  tube(body,jacket,0,1.10,0,.19,.158,.126);
  ball(body,cuff,0,1.315,0,.10,.066,.10);
  ball(body,jacket,0,1.255,-.098,.106,.087,.048);
  piece(body,new T.BoxGeometry(1,1,1),cuff,0,1.105,.127,.009,.26,.008);
  tube(body,skin,0,1.365,0,.052,.047,.052);
  ball(body,skin,0,1.455,.013,.104,.132,.105);
  ball(body,hair,0,1.505,-.019,.109,.10,.109);
  ball(body,skin,0,1.455,.113,.036,.05,.032);
  for(const s of [-1,1]){
    ball(body,skin,s*.102,1.45,.011,.025,.039,.028);
    ball(body,hair,s*.04,1.472,.109,.012,.008,.008);
  }
  ball(body,m('#774537'),0,1.414,.109,.026,.004,.005);
  const arms=[],legs=[];
  for(const s of [-1,1]){
    const arm=hinge(body,s*.193,1.24,0);arm.rotation.z=s*.08;
    tube(arm,jacket,0,-.112,0,.062,.093,.063);
    const elbow=hinge(arm,0,-.231,0);
    tube(elbow,jacket,0,-.085,0,.055,.078,.052);
    ball(elbow,skin,0,-.19,.009,.041,.064,.041);
    arms.push([arm,elbow]);
    const leg=hinge(body,s*.085,.79,0);
    tube(leg,denim,0,-.17,0,.079,.136,.079);
    const knee=hinge(leg,0,-.354,0);
    tube(knee,denim,0,-.155,0,.063,.125,.069);
    ball(knee,shoe,0,-.335,.056,.069,.064,.135);
    ball(knee,sole,0,-.375,.057,.072,.029,.136);
    legs.push([leg,knee]);
  }
  let phase=0, weight=0;
  return {root, update(dt,speed,floor){
    weight=T.MathUtils.damp(weight,Math.min(1,speed/1.6),12,dt);
    if(floor)phase+=dt*(2.3+3.3*speed);
    body.position.y=floor ? Math.abs(Math.cos(phase))*weight*.032 : .023;
    body.rotation.z=Math.sin(phase)*weight*.037;
    for(let i=0;i<2;i++){
      const swing=Math.sin(phase+i*Math.PI);
      const [leg,knee]=legs[i], [arm,elbow]=arms[i];
      leg.rotation.x=floor ? swing*weight*.66 : (i?.18:-.28);
      knee.rotation.x=floor ? Math.max(0,-swing)*weight*.79 : .74;
      arm.rotation.x=-swing*weight*.46;
      elbow.rotation.x=-.14-weight*.21;
    }
  }};
}
