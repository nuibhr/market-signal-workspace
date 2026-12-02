'use client';

import { useState } from 'react';
import { classPaths, classRanks, companionSpecies, isJobUnlocked, isPetUnlocked, jobMeta, jobs, nextBondStage, rankHint, stageTitleForLevel } from '../../community/progression.mjs';
import styles from './progression.module.css';

export function ClassPathPanel({ selected='novice', viewer, onChoose }) {
  const current = jobMeta(selected);
  const [path,setPath] = useState(current.path === 'shared' ? classPaths[0].id : current.path);
  const rights = {...viewer,tpHits:viewer.metrics?.tpHits || 0};
  const nextRank = classRanks.find(rank=>rank.tier>current.tier);
  return <section className={styles.panel} aria-label="เส้นทางคลาส">
    <div className={styles.lead}>
      <span>เลเวลเมือง {viewer.level || 1}</span>
      <h4>{current.icon} {current.name}</h4>
      <p>{nextRank ? 'ขั้นถัดไป · '+nextRank.name+' · '+rankHint(nextRank,viewer) : 'ถึงขั้นสูงสุดของเมืองแล้ว'}</p>
    </div>
    <h5>เลือกสายที่สนใจ</h5>
    <div className={styles.paths} aria-label="สามสายอาชีพ">{classPaths.map(item=><button type="button" key={item.id}
      aria-pressed={path===item.id} onClick={()=>setPath(item.id)}><span>{item.icon}</span>{item.name}</button>)}</div>
    <p className={styles.context}>{classPaths.find(p=>p.id===path).description} · สลับสายที่ปลดล็อกแล้วได้</p>
    <ol className={styles.ranks}>{classRanks.map(rank=><li key={rank.tier} data-current={current.tier===rank.tier}>
      <div className={styles.rankHead}><strong>{rank.name}</strong><span>Lv.{rank.minLevel}{rank.tp ? ' / TP '+rank.tp+' ครั้ง' : ''}</span></div>
      {jobs.filter(j=>j.tier===rank.tier && (j.path===path || j.path==='shared')).map(job=>{
        const available = isJobUnlocked(job.id,rights);
        return <button type="button" key={job.id} aria-pressed={job.id===selected} disabled={!available || !onChoose}
          className={styles.option} onClick={()=>onChoose?.(job.id)}>
          <span><strong>{job.name}</strong><small>{job.detail}</small></span>
          <em>{selected===job.id ? 'เลือกอยู่' : available ? 'พร้อมเลือก' : 'ยังล็อก'}</em>
        </button>;
      })}
    </li>)}</ol>
  </section>;
}

export function PetBond({ pet }) {
  const level = pet?.level || 1;
  const next = nextBondStage(level);
  const exp = Number(pet?.exp || 0);
  return <div className={styles.bond}>
    <strong>ความผูกพัน · {stageTitleForLevel(level)}</strong>
    <span>เลเวลคู่หู {level} / 20</span>
    <progress aria-label="EXP คู่หูในเลเวลนี้" max="100" value={level>=20 ? 100 : exp%100} />
    <small>{level>=20 ? 'ถึงเลเวลสูงสุดแล้ว' : 'อีก '+(100-exp%100)+' EXP ถึงเลเวล '+(level+1)}
      {next ? ' · ขั้น “'+next.name+'” ที่เลเวล '+next.min : ''}</small>
  </div>;
}

export function PetCollectionPanel({ selected, viewer, pet, onChoose, unsaved, onCare }) {
  return <section className={styles.panel} aria-label="คอลเลกชันคู่หู">
    <div className={styles.lead}><span>คู่หูที่เลี้ยงอยู่</span><h4>{pet?.petName || companionSpecies[0].defaultName}</h4>
      <p>{pet?.petLabel || companionSpecies[0].name} · เลเวลเมืองของคุณ {viewer.level || 1}</p></div>
    <PetBond pet={pet} />
    <button type="button" className={styles.homeButton} disabled={unsaved} onClick={onCare}>
      {unsaved ? 'บันทึกที่เลือกก่อนเข้าบ้านคู่หู' : 'ดูแลคู่หูที่บ้าน'}
    </button>
    <h5>เลือกเพื่อนร่วมทาง</h5>
    <div className={styles.species}>{companionSpecies.map(species=>{
      const owned=viewer.ownedItems?.includes('pet:'+species.id);
      const usable=isPetUnlocked(species.id,viewer);
      const staffLocked=viewer.gmKind && !usable;
      return <button type="button" className={styles.petRow} data-species={species.id} key={species.id}
        disabled={staffLocked} aria-pressed={selected===species.id} onClick={()=>onChoose(species.id)}>
        <img src={species.sprite} alt="" /><span><small>{species.collection}</small><strong>{species.name}</strong>
          <small>{owned && !staffLocked ? 'อยู่ในคลังถาวร' : staffLocked ? 'สิทธิ์ทีมใช้คู่หูเริ่มต้น' : species.badge}</small></span>
        <em>{selected===species.id ? 'เลือกอยู่' : usable ? 'พร้อมพาเดิน' : 'ดูเงื่อนไข'}</em>
      </button>;
    })}</div>
    <button className={styles.homeButton} type="button" aria-pressed={selected==='none'} onClick={()=>onChoose('none')}>
      {selected==='none' ? '✓ ' : ''}พักคู่หูที่บ้าน</button>
    <p className={styles.context}>เปลี่ยนเพื่อนร่วมทางได้โดยเก็บชื่อและ EXP เดิม การพักคู่หูจะเก็บไว้ดูแลที่บ้าน</p>
  </section>;
}
