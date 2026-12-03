const launch=document.querySelector('#launch');
const status=document.querySelector('#status');
let loaded=false;
launch.addEventListener('click',async()=>{
  if(loaded||launch.disabled)return;
  launch.disabled=true;status.textContent='Starting the 3D renderer…';
  try {
    const {start}=await import('./walk-runtime.mjs?v=three1');
    await start({status});
    loaded=true;launch.hidden=true;status.textContent='';
  }catch(error){
    console.error('Type B tour could not start',error);
    document.querySelector('#house').hidden=true;
    document.querySelector('#poster').hidden=false;
    status.textContent='The interactive view couldn’t start. The image preview is still available.';
    launch.textContent='Retry 3D';launch.disabled=false;
  }
});
