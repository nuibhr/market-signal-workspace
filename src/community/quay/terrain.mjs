export const WORLD = { width:1500, height:1000, stride:31, speed:178, acceleration:600, yScale:.72 };
export const spawn = {x:788,y:663};
export const atlasRoot = '/community/quay/';
export const distance = (a,b) => Math.hypot(b.x-a.x,(b.y-a.y)/WORLD.yScale);
const CELL = 26;
const quayGround = [[81,459],[235,371],[255,283],[403,182],[569,126],[700,218],[811,162],[956,181],[1096,246],[1118,302],[1099,325],[1214,376],[1302,366],[1438,432],[1370,512],[1245,561],[1192,661],[1046,739],[980,839],[979,984],[523,984],[514,848],[422,800],[344,730],[322,654],[244,600],[225,557],[105,511]];
const quayObstacles = [
  [[618,412],[666,367],[759,340],[852,374],[888,424],[876,465],[801,507],[702,507],[625,469]],
  [[531,483],[551,463],[659,515],[645,551],[533,502]],
  [[840,522],[929,467],[962,488],[945,513],[864,555]],
  [[536,348],[632,299],[661,324],[564,383]],
  [[844,317],[866,297],[969,343],[949,378]],
];
export function inside(point,polygon) {
  let result=false;
  for (let i=0,j=polygon.length-1;i<polygon.length;j=i++) {
    const [x,y]=polygon[i], [px,py]=polygon[j];
    if ((y>point.y)!==(py>point.y) && point.x<(px-x)*(point.y-y)/(py-y)+x) result=!result;
  }
  return result;
}
function interpolate(a,b,t) { return {x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t}; }
function walkMesh(ground,obstacles) {
  function walkable(point) {
    return Number.isFinite(point?.x) && Number.isFinite(point?.y) && inside(point,ground) && !obstacles.some(p=>inside(point,p));
  }
  function clearSegment(a,b) {
    const n=Math.max(1,Math.ceil(distance(a,b)/7));
    for(let i=0;i<=n;i++) if(!walkable(interpolate(a,b,i/n))) return false;
    return true;
  }
  const key=(c,r)=>c+','+r;
  const grid=new Map();
  for(let r=0;r*CELL<WORLD.height;r++) for(let c=0;c*CELL<WORLD.width;c++) {
    const point={x:c*CELL+CELL/2,y:r*CELL+CELL/2};
    if(walkable(point)) grid.set(key(c,r),{c,r,point,neighbors:[]});
  }
  for(const node of grid.values()) {
    for(const [dc,dr] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]]) {
      const other=grid.get(key(node.c+dc,node.r+dr));
      if(other && clearSegment(node.point,other.point)) node.neighbors.push(other);
    }
  }
  function nearest(point,visible=false) {
    let best,score=Infinity;
    for(const node of grid.values()) {
      const d=distance(point,node.point);
      if(d<score && (!visible || clearSegment(point,node.point))) {best=node;score=d;}
    }
    return best;
  }
  function pathTo(origin,requested) {
    if(!walkable(origin) || !Number.isFinite(requested?.x) || !Number.isFinite(requested?.y)) return [origin];
    const goal=walkable(requested) ? requested : nearest(requested).point;
    if(clearSegment(origin,goal)) return [origin,goal];
    const start=nearest(origin,true), end=nearest(goal,true);
    if(!start || !end) return [origin];
    const pending=new Set([start]), costs=new Map([[start,0]]), parent=new Map();
    while(pending.size) {
      let best,score=Infinity;
      for(const n of pending) {
        const f=costs.get(n)+distance(n.point,end.point);
        if(f<score){score=f;best=n;}
      }
      if(best===end) {
        const nodes=[goal];for(let p=end;p;p=parent.get(p)) nodes.unshift(p.point);
        const path=[origin];
        for(let i=0;i<nodes.length;) {
          let j=nodes.length-1;
          while(j>i && !clearSegment(path.at(-1),nodes[j])) j--;
          if(distance(path.at(-1),nodes[j])>.05) path.push(nodes[j]);i=j+1;
        }
        return path;
      }
      pending.delete(best);
      for(const next of best.neighbors) {
        const cost=costs.get(best)+distance(best.point,next.point);
        if(cost>=(costs.get(next)??Infinity)) continue;
        parent.set(next,best);costs.set(next,cost);pending.add(next);
      }
    }
    return [origin];
  }
  return {walkable,clearSegment,pathTo};
}
const quay=walkMesh(quayGround,quayObstacles);
const market=walkMesh([[210,305],[309,229],[1184,229],[1276,300],[1276,901],[844,901],[844,988],[664,988],[664,901],[210,901]],[]);
const mesh=zone=>zone==='market'?market:quay;
export const walkable=(point,zone)=>mesh(zone).walkable(point);
export const clearSegment=(a,b,zone)=>mesh(zone).clearSegment(a,b);
export const pathTo=(from,to,zone)=>mesh(zone).pathTo(from,to);
export function inDirection(start,dx,dy,range=WORLD.stride,zone='quay') {
  const length=Math.hypot(dx,dy);
  if(!length) return start;
  let point=start;
  for(let d=Math.min(5,range);d<=range;d=Math.min(range,d+5)) {
    const next={x:start.x+dx/length*d,y:start.y+dy/length*d*WORLD.yScale};
    if(!walkable(next,zone)) break;
    point=next;if(d===range) break;
  }
  return point;
}
export function makeTravel(start,target,now,heading={dx:1,dy:1},zone='quay') {
  const path=pathTo(start,target,zone);
  const lengths=path.slice(1).map((p,i)=>distance(path[i],p));
  const total=lengths.reduce((a,b)=>a+b,0);
  const ramp=Math.min(WORLD.speed/WORLD.acceleration,Math.sqrt(total/WORLD.acceleration));
  const peak=ramp*WORLD.acceleration;
  const cruise=peak ? Math.max(0,(total-peak*ramp)/peak) : 0;
  return {path,lengths,total,ramp,peak,cruise,start:now,duration:(2*ramp+cruise)*1000,heading};
}
export function travelAt(route,now) {
  const {path,total,ramp,peak,cruise}=route;
  const t=Math.max(0,(now-route.start)/1000), end=2*ramp+cruise;
  const moving=total>.1 && t<end;
  let traveled=total;
  if(moving) {
    if(t<ramp) traveled=WORLD.acceleration*t*t/2;
    else if(t<ramp+cruise) traveled=peak*(t-ramp/2);
    else traveled=total-WORLD.acceleration*(end-t)**2/2;
  }
  let left=traveled;
  for(let i=0;i<route.lengths.length;i++) {
    const len=route.lengths[i];
    if(left<=len || i===route.lengths.length-1) {
      const a=path[i],b=path[i+1];
      if(len<.01) break;
      return {...interpolate(a,b,Math.min(1,left/len)),dx:b.x-a.x,dy:b.y-a.y,moving,traveled};
    }
    left-=len;
  }
  return {...path.at(-1),...route.heading,moving:false,traveled};
}
