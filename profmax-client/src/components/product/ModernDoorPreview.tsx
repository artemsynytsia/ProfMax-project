import {useId} from 'react';
import {modernGroup,modernDecor} from '../../lib/modernDecor';
import {API_BASE} from '../../lib/api';
export default function ModernDoorPreview({productId,decor,alt,className,onError}:{productId:string;decor?:string;alt:string;className?:string;onError:()=>void}){
 const id=useId().replace(/:/g,'');const g=modernGroup(productId);const c=modernDecor(decor);if(!g)return null;const o=g.options.find(o=>o.decor===decor)??g.options[0];const actual=Boolean(o.photo);const visual=o.visualization;const view=actual?`0 0 ${o.photoWidth} ${o.photoHeight}`:g.viewBox.join(' ');const w=actual?o.photoWidth:g.width,h=actual?o.photoHeight:g.height;const href=API_BASE+(o.photo||g.baseImage);const color=(c?.hex??'#b89768').match(/\w\w/g)!.map(n=>parseInt(n,16)/255);const factor=.5;const row=(v:number)=>[.2126*factor,.7152*factor,.0722*factor,0,v-factor*g.baseline];const matrix=[...row(color[0]),...row(color[1]),...row(color[2]),0,0,0,1,0].join(' ');
 return <svg role="img" aria-label={alt} className={className} data-modern-model={g.model} data-modern-decor={o.decor} data-modern-mode={visual?'visualization':'source'} width="100%" height="100%" viewBox={view} style={{display:'block',opacity:1,filter:'none',boxShadow:'none'}}>
 <defs><filter id={id+'-tone'} colorInterpolationFilters="sRGB"><feColorMatrix type="matrix" values={matrix}/></filter><mask id={id+'-wood'} maskUnits="userSpaceOnUse" x="0" y="0" width={g.width} height={g.height} style={{maskType:'luminance'}}><path d={g.woodPath} fill="white"/>{g.glassPaths.map((p,i)=><path key={i} d={p} fill="black" fillRule="evenodd"/>)}</mask></defs>
 <image data-modern-source="true" href={href} width={w} height={h} preserveAspectRatio="xMidYMid meet" onError={onError}/>
 {visual&&<image data-modern-tone="true" href={API_BASE+g.baseImage} width={g.width} height={g.height} filter={`url(#${id}-tone)`} mask={`url(#${id}-wood)`} onError={onError}/>}
 </svg>;
}
