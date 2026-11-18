import { useId } from 'react';
import DoorPhoto from './DoorPhoto';

type Rect = readonly [number, number, number, number];
// Verified source-photo coordinates. Glazing and hardware are never recolored.
const profiles: Record<string, {model:number;baseline:number;glass:readonly Rect[]}> = {
  "6ca63214f0e99646.jpg": {
    "model": 801,
    "baseline": 0.49971,
    "glass": []
  },
  "31494265e920cbc7.jpg": {
    "model": 803,
    "baseline": 0.80587,
    "glass": [
      [
        365,
        44,
        95,
        954
      ]
    ]
  },
  "6241d6939ef654cd.jpg": {
    "model": 805,
    "baseline": 0.64758,
    "glass": [
      [
        304,
        38,
        392,
        445
      ],
      [
        304,
        573,
        392,
        425
      ]
    ]
  },
  "2c275437fe6a12a6.jpg": {
    "model": 807,
    "baseline": 0.59414,
    "glass": [
      [
        310,
        274,
        379,
        142
      ],
      [
        310,
        629,
        379,
        142
      ]
    ]
  },
  "48efe29fa5957349.jpg": {
    "model": 809,
    "baseline": 0.31291,
    "glass": [
      [
        310,
        189,
        380,
        57
      ],
      [
        310,
        390,
        380,
        57
      ],
      [
        310,
        592,
        380,
        58
      ],
      [
        310,
        795,
        380,
        57
      ]
    ]
  },
  "d109c745465a0779.webp": {
    "model": 811,
    "baseline": 0.18109,
    "glass": [
      [
        362,
        38,
        59,
        960
      ],
      [
        581,
        38,
        58,
        960
      ]
    ]
  },
  "2d5df78b3fa20beb.jpg": {
    "model": 802,
    "baseline": 0.61621,
    "glass": [
      [
        366,
        44,
        57,
        954
      ]
    ]
  },
  "85e254955edaba08.jpg": {
    "model": 804,
    "baseline": 0.59762,
    "glass": [
      [
        454,
        44,
        93,
        954
      ]
    ]
  },
  "cfaa6720071bff11.jpg": {
    "model": 806,
    "baseline": 0.49971,
    "glass": [
      [
        304,
        483,
        391,
        90
      ]
    ]
  },
  "f1513138d97db40f.jpg": {
    "model": 808,
    "baseline": 0.53633,
    "glass": [
      [
        363,
        38,
        275,
        960
      ]
    ]
  },
  "d39504b7bc5781b2.jpg": {
    "model": 810,
    "baseline": 0.62405,
    "glass": [
      [
        310,
        189,
        380,
        57
      ],
      [
        310,
        795,
        380,
        57
      ]
    ]
  },
  "a626cd3536c20f64.webp": {
    "model": 812,
    "baseline": 0.33789,
    "glass": [
      [
        304,
        38,
        392,
        960
      ]
    ]
  }
};
interface Props {src:string;alt:string;hex?:string|null;className?:string;onError:()=>void}
export default function SolidDoorPreview({src,alt,hex,className,onError}:Props) {
  const id=useId().replace(/:/g,'');
  const profile=profiles[src.split(/[?#]/)[0].split('/').pop()??''];
  if(!profile || !hex || !/^#[0-9a-f]{6}$/i.test(hex)) return <DoorPhoto src={src} alt={alt} className={className} onError={onError}/>;
  // Add the chosen color to a normalized, low-contrast relief. Multiplying by
  // the original brightness crushed dark sources and clipped pale models.
  const contrast=.35;
  const tint=[1,3,5].map(index=>Math.max(.19,Math.min(.92,parseInt(hex.slice(index,index+2),16)/255)));
  const matrix=tint.map(value=>[.2126*contrast,.7152*contrast,.0722*contrast,0,value-contrast*profile.baseline].join(' ')).join(' ')+' 0 0 0 1 0';
  const handleX=[801,802,803,804,807,809,810].includes(profile.model) ? 323 : 316;
  const preserved:Rect[]=[...profile.glass,[handleX,519,25,27],[handleX+13,525,43,9],[688,136,10,43],[688,863,10,43]];
  return <svg className={className} role="img" aria-label={alt} data-solid-model={profile.model} data-solid-decor={hex}
    width="100%" height="100%" viewBox="0 0 128 272" preserveAspectRatio="xMidYMid meet" style={{display:'block',filter:'none',boxShadow:'none',opacity:1}}>
    <defs>
      <filter id={id+'-tint'} x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
        <feColorMatrix type="matrix" values={matrix}/>
      </filter>
      <mask id={id+'-surface'} maskUnits="userSpaceOnUse" x="0" y="0" width="1000" height="1000" style={{maskType:'luminance'}}>
        <rect width="1000" height="1000" fill="white"/>
        {preserved.map(([x,y,width,height],index)=><rect key={index} x={x} y={y} width={width} height={height} fill="black"/>)}
      </mask>
    </defs>
    <svg x="7.6" y="16" width="112.8" height="240" viewBox="265 0 470 1000" overflow="hidden">
      <image href={src} width="1000" height="1000" onError={onError}/>
      <g mask={'url(#'+id+'-surface)'}><image data-solid-surface="true" href={src} width="1000" height="1000" filter={'url(#'+id+'-tint)'}/></g>
      {/* A fine edge keeps white doors distinct from a pale page, without a shadow. */}
      <rect x="266" y="1" width="467" height="998" fill="none" stroke="#747b77" strokeOpacity=".5" strokeWidth="2"/>
    </svg>
  </svg>;
}
