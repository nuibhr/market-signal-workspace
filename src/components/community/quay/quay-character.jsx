'use client';
import { useState } from 'react';
import { Check, LockKeyhole, Save } from 'lucide-react';
import { characters, costumes, isCostumeUnlocked, isJobUnlocked, isPetUnlocked, jobMeta, restrictGmLook } from '../../../community/appearance.mjs';
import { classRanks, companionSpecies, jobs, rankHint, stageTitleForLevel } from '../../../community/progression.mjs';
import { BOX_PRICE, gear, gearById, availableGear, gearOdds } from '../../../community/gear.mjs';
import { canWearGear } from '../../../community/appearance.mjs';
import { atlasRoot } from '../../../community/quay/terrain.mjs';
import { guilds } from '../../../community/quay/catalog.mjs';
import s from './quay.module.css';

export default function QuayCharacter({viewer,look,pet,rank,progress,initialArea,onSave,onCare,onBuy,onGear,onRewards,busy,guest}) {
  const [draft,setDraft]=useState(()=>({...look,pose:'standing'}));
  const [area,setArea]=useState(initialArea||'look'),[path,setPath]=useState(jobMeta(look.job).path==='shared'?'markets':jobMeta(look.job).path);
  const [petName,setPetName]=useState(pet?.petName||''),[petChosen,setPetChosen]=useState(false);
  const change=(k,v)=>setDraft(old=>({...old,[k]:v}));
  const access={...viewer,tpHits:viewer.metrics?.tpHits||0};
  const pickSet=[['look','รูปลักษณ์'],['class','คลาส'],['pets','คู่หู'],['gear','อุปกรณ์']];
  const selectedGuild=guilds.find(g=>g.id===path);
  const owned=viewer.ownedItems||[];
  const collection=availableGear(owned);
  const form=progress?.form||0;
  const portrait=draft.character==='short'?'hero-'+rank.id:draft.character;
  const unlocked=isCostumeUnlocked(draft.costume,access)&&isPetUnlocked(draft.pet,access)&&isJobUnlocked(draft.job,access);
  return <div className={s.characterPanel}>
    <figure className={s.characterHero}>
      <div className={s.appearancePreview} data-hero={draft.character==='short'} style={{backgroundImage:'url('+atlasRoot+'actor-'+portrait+'.webp)'}}>
        {draft.costume!=='traveler'&&<img className={s.previewCostume} src={atlasRoot+'wear-'+draft.costume+'-front.webp'} alt=""/>}
        {['hat','hand'].map(slot=>gearById.has(draft[slot])&&<img key={slot} className={slot==='hat'?s.previewHat:s.previewHand} src={gearById.get(draft[slot]).image} alt=""/>)}
        {draft.pet!=='none'&&<img className={s.previewPet} src={atlasRoot+'pet-'+draft.pet+(form?'-form-'+form:'-idle')+'.webp'} alt=""/>}
      </div>
      <figcaption><strong>{draft.alias||'นักเดินทาง'}</strong><span>{rank.name} · {jobMeta(draft.job).name}</span>
        {progress?.points>0&&<small>{progress.title} · {progress.points} แต้ม</small>}</figcaption>
    </figure>
    <nav className={s.tabs} aria-label="หมวดตัวละคร">{pickSet.map(([id,l])=><button key={id} type="button" aria-pressed={area===id} onClick={()=>setArea(id)}>{l}</button>)}</nav>
    {area==='look'&&<>
      <div className={s.characterStrip}>{characters.map(c=><button data-character={c.id} type="button" key={c.id} aria-pressed={draft.character===c.id} onClick={()=>change('character',c.id)}>
        <img alt="" src={atlasRoot+'face-'+(c.id==='short'?'hero-rookie':c.id)+'.webp'}/><span>{c.name}</span></button>)}</div>
      <label className={s.label}>ชื่อบนลาน<input value={draft.alias||''} maxLength={24} onChange={e=>change('alias',e.target.value)}/></label>
      <h3>เครื่องแต่งกาย</h3><div className={s.choiceList}>{costumes.map(c=><div key={c.id}>
        <button type="button" aria-pressed={draft.costume===c.id} disabled={!isCostumeUnlocked(c.id,access)} onClick={()=>change('costume',c.id)}>
          {c.id==='traveler'?<img src={atlasRoot+'face-'+draft.character+'.webp'} alt=""/>:<img src={atlasRoot+'wear-'+c.id+'-front.webp'} alt=""/>}
          <span><strong>{c.name}</strong><small>{isCostumeUnlocked(c.id,access)?'สวมได้':c.badge}</small></span>{draft.costume===c.id?<Check/>:!isCostumeUnlocked(c.id,access)&&<LockKeyhole/>}</button>
        {!guest&&!viewer.gmKind&&!isCostumeUnlocked(c.id,access)&&c.coinPrice>0&&<button className={s.buy} disabled={busy||viewer.coins<c.coinPrice} onClick={()=>onBuy('costume',c.id)}>แลก {c.coinPrice} เหรียญ</button>}
      </div>)}</div>
    </>}
    {area==='class'&&<>
      <div className={s.marketProgress}><strong>{progress?.points?progress.title:'ฉายาภารกิจตลาด'}</strong><span>{progress?.points||0} แต้ม</span></div>
      <div className={s.guilds}>{guilds.map(g=><button key={g.id} aria-pressed={path===g.id} data-guild={g.id} onClick={()=>setPath(g.id)}>
        <img alt="" src={atlasRoot+'guild-'+g.image+'.webp'}/><strong>{g.name}</strong></button>)}</div>
      <div className={s.paperNote}><strong>{selectedGuild.title}</strong><p>{selectedGuild.perk}</p></div>
      <div className={s.rankList}>{classRanks.map(rank=><section key={rank.tier}><header><strong>{rank.name}</strong><small>{rankHint(rank,viewer)}</small></header>
        {jobs.filter(j=>j.tier===rank.tier&&(j.path===path||j.path==='shared')).map(j=><button key={j.id} disabled={!isJobUnlocked(j.id,access)} aria-pressed={draft.job===j.id} onClick={()=>change('job',j.id)}>
          {j.name}{draft.job===j.id?<Check size={16}/>:!isJobUnlocked(j.id,access)&&<LockKeyhole size={15}/>}</button>)}</section>)}</div>
    </>}
    {area==='pets'&&<>
      <div className={s.choiceList}>{companionSpecies.map(p=><div key={p.id}><button data-pet={p.id} disabled={!isPetUnlocked(p.id,access)} aria-pressed={draft.pet===p.id} onClick={()=>{change('pet',p.id);setPetChosen(true);}}>
        <img alt="" src={atlasRoot+'pet-'+p.id+(form?'-form-'+form:'-idle')+'.webp'}/><span><strong>{p.name}</strong><small>{p.badge}</small></span>{draft.pet===p.id?<Check/>:!isPetUnlocked(p.id,access)&&<LockKeyhole/>}</button>
        {!guest&&!viewer.gmKind&&!isPetUnlocked(p.id,access)&&<button className={s.buy} disabled={busy||viewer.coins<p.coinPrice} onClick={()=>onBuy('pet',p.id)}>แลก {p.coinPrice} เหรียญ</button>}</div>)}</div>
      <button className={s.textButton} aria-pressed={draft.pet==='none'} onClick={()=>{change('pet','none');setPetChosen(true);}}>พักคู่หูที่บ้าน</button>
      <div className={s.paperNote}><strong>{['ร่างเริ่มต้น','ร่างตื่นรู้','ร่างผู้พิทักษ์'][form]}</strong><p>{progress?.next?'ร่างถัดไปที่ '+progress.next+' แต้มจากภารกิจลงทุน':'ร่างตื่นรู้ที่ 500 แต้ม และร่างผู้พิทักษ์ที่ 1,500 แต้ม'}</p></div>
      {!guest&&pet&&<div className={s.petCare}><h3>{pet.petName} · {stageTitleForLevel(pet.level)}</h3><p>เลเวลคู่หู {pet.level} · {pet.exp} EXP</p>
        <div className={s.row}>{[['pet','ลูบหัว',pet.petReady],['feed','ให้อาหาร · 10 เหรียญ',pet.feedReady&&viewer.coins>=10],['train','ฝึก · 20 เหรียญ',pet.trainReady&&viewer.coins>=20]].map(([id,label,ready])=><button key={id} disabled={!ready||busy} onClick={()=>onCare(id)}>{label}</button>)}</div>
        <label className={s.label}>ชื่อคู่หู<input value={petName} maxLength={24} onChange={e=>setPetName(e.target.value)}/></label><button className={s.textButton} disabled={busy||petName.trim().length<2||petName===pet.petName} onClick={()=>onCare('rename',petName)}>บันทึกชื่อคู่หู</button>
      </div>}
    </>}
    {area==='gear'&&<>{['hat','hand'].map(slot=><section key={slot}><h3>{slot==='hat'?'หมวก':'ของถือ'}</h3><div className={s.gearGrid}>
      <button aria-pressed={draft[slot]==='none'} onClick={()=>change(slot,'none')}>ถอดออก</button>
      {gear.filter(g=>g.slot===slot&&canWearGear(slot,g.id,access)).map(g=><button key={g.id} aria-pressed={draft[slot]===g.id} onClick={()=>change(slot,g.id)}><img src={g.image} alt=""/>{g.name}</button>)}</div>
      </section>)}
      <button className={s.textButton} onClick={onRewards}>กล่องรางวัลจากภารกิจ</button>
      {!guest&&collection.length>0&&<details className={s.detail}><summary>แลกอุปกรณ์ · {viewer.coins||0} เหรียญ</summary>
        <button type="button" className={s.secondary} disabled={busy||viewer.coins<BOX_PRICE} onClick={()=>onGear('box')}>เปิดกล่องอุปกรณ์ · {BOX_PRICE} เหรียญ</button>
        <p>{gearOdds(owned).filter(tier=>tier.percent>0).map(tier=>tier.name+' '+tier.percent.toFixed(1)+'%').join(' · ')}</p>
        <div className={s.gearGrid}>{collection.map(item=><button key={item.id} disabled={busy||viewer.coins<item.tier.price} onClick={()=>onGear('direct',item.id)}>
          <img src={item.image} alt=""/>{item.name} · {item.tier.price} เหรียญ</button>)}</div>
      </details>}
    </>}
    <footer className={s.saveBar}><span>{jobMeta(draft.job).name} · Lv.{viewer.level||1}</span>
      <button className={s.primary} disabled={!unlocked||busy} onClick={()=>onSave({...restrictGmLook(draft,viewer.gmKind),chooseCompanion:petChosen})}><Save size={16}/>{busy?'กำลังบันทึก…':'บันทึกตัวละคร'}</button></footer>
  </div>;
}
