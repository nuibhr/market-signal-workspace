'use client';
import {useEffect,useState} from 'react';
import {Pause,Play,X} from 'lucide-react';
import s from './quay.module.css';

export default function HarborHeader({title,Icon,onClose,radio=false}){
  const [permitted,setPermitted]=useState(false),[paused,setPaused]=useState(false);
  useEffect(()=>{
    const motion=matchMedia('(prefers-reduced-motion: reduce)');
    const update=()=>setPermitted(!motion.matches&&!document.hidden&&!navigator.connection?.saveData);
    update();
    try{setPaused(sessionStorage.getItem('quay.harbor.pause')==='1');}catch{}
    document.addEventListener('visibilitychange',update);motion.addEventListener('change',update);
    return ()=>{document.removeEventListener('visibilitychange',update);motion.removeEventListener('change',update);};
  },[]);
  function toggle(){setPaused(!paused);try{sessionStorage.setItem('quay.harbor.pause',paused?'0':'1');}catch{}}
  return <header className={s.harborHead} data-radio={radio}>
    {permitted&&!paused&&<video src={radio?"/quay-social/town-crier.mp4":"/quay-social/harbor.mp4"} muted autoPlay playsInline loop={!radio} aria-hidden="true" tabIndex={-1}/>}
    <div className={s.harborControls}>{permitted&&<button aria-label={paused?'เล่นภาพเคลื่อนไหว':'พักภาพเคลื่อนไหว'} onClick={toggle}>{paused?<Play size={16}/>:<Pause size={16}/>}</button>}
    <button onClick={onClose} aria-label="ปิดหน้าต่าง"><X size={19}/></button></div>
    <div className={s.harborTitle}><Icon size={18}/><h2 id="quay-dialog-title">{title}</h2></div>
  </header>;
}
