import { useId } from 'react';
import { caroGroup,caroDecor } from '../../lib/caroDecor';
import { API_BASE } from '../../lib/api';
interface Props {productId:string;decor?:string;alt:string;className?:string;onError:()=>void}
export default function CaroDoorPreview({productId,decor,alt,className,onError}:Props){
 const id=useId().replace(/:/g,'');const group=caroGroup(productId);const tone=caroDecor(decor);
 if(!group)return null;const {width:w,height:h}=group;
 const relief=[.2126*.7,.7152*.7,.0722*.7,0,1-.7*group.baseline];const matrix=[...relief,...relief,...relief,0,0,0,1,0].join(' ');
 const actual=group.options.find(o=>o.decor===decor)?.photo;
 if(actual)return <svg role="img" aria-label={alt} className={className} data-caro-model={group.model} data-caro-decor={decor??''} data-caro-photo="manufacturer" width="100%" height="100%" viewBox={`0 0 ${w} ${h}`} style={{display:'block',filter:'none',boxShadow:'none',opacity:1}}><image href={API_BASE+actual} width={w} height={h} preserveAspectRatio="xMidYMid meet" onError={onError}/></svg>;
 const flat=group.width===216;const outer=flat?`M0 0 H${w} V${h} H0 Z`:`M3 2 H${w-3} L${w-12} 20 V${h} H13 V20 Z`;
 return <svg role="img" aria-label={alt} className={className} data-caro-model={group.model} data-caro-decor={decor??''} width="100%" height="100%" viewBox={`0 0 ${w} ${h}`} style={{display:'block',filter:'none',boxShadow:'none',opacity:1}}>
  <defs><filter id={id+'-relief'} colorInterpolationFilters="sRGB"><feColorMatrix type="matrix" values={matrix}/></filter>
  <mask id={id+'-material'} maskUnits="userSpaceOnUse" x="0" y="0" width={w} height={h} style={{maskType:'luminance'}}><path d={outer} fill="white"/>{group.glassPaths.map((d,i)=><path key={i} d={d} fill="black"/>)}
  {group.model.startsWith('50 ')&&<><circle cx="45" cy="262" r="8" fill="black"/><path d="M43 255 L80 260 V268 L43 268 Z" fill="black"/><rect x="202" y="70" width="7" height="32" fill="black"/><rect x="202" y="350" width="7" height="32" fill="black"/></>}
  </mask></defs>
  <image href={API_BASE+group.baseImage} width={w} height={h} onError={onError}/>
  {tone&&<g mask={`url(#${id}-material)`} style={{isolation:'isolate'}}>
    <rect width={w} height={h} fill={tone.hex}/>
    <image href={API_BASE+group.baseImage} width={w} height={h} filter={`url(#${id}-relief)`} style={{mixBlendMode:'multiply'}}/>
  </g>}
 </svg>;
}
