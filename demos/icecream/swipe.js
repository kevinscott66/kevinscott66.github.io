export function getSwipeStep(dx,dy,width){
  const threshold=Math.max(40,Math.min(70,width*.18));
  return Math.abs(dx)>=threshold&&Math.abs(dx)>Math.abs(dy)*1.25?(dx<0?1:-1):0;
}
export function bindProductSwipe(scene,onSwipe,onStart=()=>{}){
  let gesture=null,suppressClick=false,ignoreMouseUntil=0;
  const reset=()=>{
    scene.classList.remove('dragging');
    scene.style.setProperty('--drag-x','0px');
    scene.style.setProperty('--neighbor-drag','0px');
    gesture=null;
  };
  const start=(id,x,y)=>{
    suppressClick=false;gesture={id,x,y,dragging:false};
  };
  const move=(id,x,y)=>{
    const g=gesture;if(!g||g.id!==id)return false;
    const dx=x-g.x,dy=y-g.y;
    if(!g.dragging){
      if(Math.abs(dy)>12&&Math.abs(dy)>Math.abs(dx)){reset();return false;}
      if(Math.abs(dx)<10||Math.abs(dx)<=Math.abs(dy)*1.25)return false;
      g.dragging=true;onStart();scene.classList.add('dragging');
    }
    const offset=Math.max(-scene.clientWidth*.8,Math.min(scene.clientWidth*.8,dx));
    scene.style.setProperty('--drag-x',offset+'px');
    scene.style.setProperty('--neighbor-drag',offset*.45+'px');
    return true;
  };
  const finish=(id,x,y)=>{
    const g=gesture;if(!g||g.id!==id)return;
    const step=g.dragging?getSwipeStep(x-g.x,y-g.y,scene.clientWidth):0;
    suppressClick=g.dragging;reset();if(step)onSwipe(step);
  };
  // Use native touch events for fingers, independently of Safari's pointer cancellation.
  // Cancel only a confirmed horizontal move; vertical scrolling and pinch zoom stay native.
  scene.addEventListener('touchstart',e=>{
    ignoreMouseUntil=Date.now()+800;
    if(e.touches.length!==1){reset();return;}
    const t=e.touches[0];start(t.identifier,t.clientX,t.clientY);
  },{passive:true});
  scene.addEventListener('touchmove',e=>{
    if(e.touches.length!==1){reset();return;}
    const t=e.touches[0];
    if(move(t.identifier,t.clientX,t.clientY)&&e.cancelable)e.preventDefault();
  },{passive:false});
  scene.addEventListener('touchend',e=>{
    ignoreMouseUntil=Date.now()+800;
    const t=Array.from(e.changedTouches).find(t=>t.identifier===gesture?.id);
    if(t)finish(t.identifier,t.clientX,t.clientY);
  });
  scene.addEventListener('touchcancel',reset);
  // Mouse/pen retain pointer capture even when dragged beyond the stage.
  scene.addEventListener('pointerdown',e=>{
    if(e.pointerType==='touch'||Date.now()<ignoreMouseUntil||!e.isPrimary||e.button!==0)return;
    start(e.pointerId,e.clientX,e.clientY);
  });
  scene.addEventListener('pointermove',e=>{
    if(e.pointerType!=='touch'&&Date.now()>=ignoreMouseUntil&&move(e.pointerId,e.clientX,e.clientY))scene.setPointerCapture(e.pointerId);
  });
  scene.addEventListener('pointerup',e=>{
    if(e.pointerType!=='touch'&&Date.now()>=ignoreMouseUntil)finish(e.pointerId,e.clientX,e.clientY);
  });
  scene.addEventListener('pointercancel',e=>{if(e.pointerType!=='touch')reset();});
  scene.addEventListener('lostpointercapture',e=>{if(e.pointerType!=='touch'&&gesture?.id===e.pointerId)reset();});
  scene.addEventListener('click',e=>{if(suppressClick){e.preventDefault();e.stopImmediatePropagation();suppressClick=false;}},true);
  window.addEventListener('resize',reset);
}
