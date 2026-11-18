import { useId } from 'react';

type Box = [number,number,number,number];
type GlassProfile = {width:number;height:number;baseline:number;woodPath:string;glassPaths:string[];hardwarePaths:string[];hardwareEllipses:Box[];glassSamples:Box[];woodSample:Box};
/** Masks follow the existing original photographs, not a guessed glass tint. */
export const vporteGlassProfiles:Record<string,GlassProfile> = {
  'vita-di-legno-1': {
    width:600,height:1200,baseline:.78,woodPath:'M30 0H574V1200H30Z',
    glassPaths:[144,386,630,873].flatMap((y,i)=>[155,310].map(x=>`M${x} ${y}h140v${[228,228,225,226][i]}h-140Z`)),
    hardwareEllipses:[[114,687,13,14]],hardwarePaths:['M114 684C129 684 147 679 165 680L169 681L168 684C149 687 133 693 116 693Z'],
    glassSamples:[155,395,640,883].flatMap(y=>[165,320].map(x=>[x,y,120,205] as Box)),woodSample:[100,100,25,500],
  },
  'vita-di-legno-3': {
    width:600,height:1200,baseline:.73,woodPath:'M30 0H574V1200H30Z',
    glassPaths:['M155 144H294V374H241V615H155Z','M310 144H448V615H355V374H310Z','M155 630H241V870H294V1098H155Z','M355 630H448V1098H310V870H355Z'],
    hardwareEllipses:[[114,687,13,14]],hardwarePaths:['M114 684C129 684 147 679 165 680L169 681L168 684C149 687 133 693 116 693Z'],
    glassSamples:[[165,160,115,190],[165,400,65,200],[320,160,115,190],[365,400,70,200],[165,645,65,200],[165,890,115,190],[365,645,70,200],[320,890,115,190]],woodSample:[100,100,25,500],
  },
  'vporte-linea-arte-03': {
    width:832,height:1792,baseline:.835,woodPath:'M0 0H832V1775H0Z',glassPaths:['M276 310H534V1120H276Z'],
    hardwareEllipses:[[694,1030,22,22]],hardwarePaths:['M604 1025Q640 1027 656 1026L695 1026V1036Q654 1031 630 1036L604 1034Z'],
    glassSamples:[[295,335,215,750]],woodSample:[100,200,30,700],
  },
  'vporte-vp-1': {
    width:236,height:499,baseline:.56,woodPath:'M0 0H236V499H0Z',glassPaths:['M55 28H125V482H55V301H74V265H55Z'],
    hardwareEllipses:[[39,283,7,7]],hardwarePaths:['M37 281L65 281L66 284L38 286Z'],
    glassSamples:[[62,35,55,215],[82,272,35,20],[62,312,55,155]],woodSample:[150,50,30,400],
  },
};
export const hasVporteGlassProfile=(slug:string)=>Boolean(vporteGlassProfiles[slug]);

/** Each gallery slide owns its filter, so neighbouring finishes keep their own tone. */
export default function VPorteDoorPreview({src,hex,alt,className,modelSlug}:{src:string;hex?:string;alt:string;className?:string;modelSlug?:string}) {
  const id = 'vporte-' + useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const tint = hex ? [1,3,5].map(index=>parseInt(hex.slice(index,index+2),16)/255) : [];
  const matrix = tint.map(value=>`${.2126*value} ${.7152*value} ${.0722*value} 0 0`).join(' ')+' 0 0 0 1 0';
  const profile=modelSlug?vporteGlassProfiles[modelSlug]:undefined;
  if (profile) {
    const {width,height}=profile;
    const woodMatrix=hex ? tint.map(value=>`${.2126*.45} ${.7152*.45} ${.0722*.45} 0 ${value-.45*profile.baseline}`).join(' ')+' 0 0 0 1 0' : '1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 1 0';
    return <svg className={className} data-vporte-preview={modelSlug} data-vporte-decor={hex}
      role="img" aria-label={alt} width={width} height={height} viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="xMidYMid meet" style={{display:'block',filter:'none'}}>
      <defs>
        <filter id={id} colorInterpolationFilters="sRGB"><feColorMatrix type="matrix" values={woodMatrix}/></filter>
        <mask id={id+'-wood'} x="0" y="0" width={width} height={height} maskUnits="userSpaceOnUse" style={{maskType:'luminance'}}>
          <path d={profile.woodPath} fill="white"/>
          {profile.glassPaths.map((d,i)=><path key={'glass-'+i} d={d} fill="black"/>)}
          {profile.hardwareEllipses.map(([cx,cy,rx,ry],i)=><ellipse key={'handle-'+i} cx={cx} cy={cy} rx={rx} ry={ry} fill="black"/>)}
          {profile.hardwarePaths.map((d,i)=><path key={'metal-'+i} d={d} fill="black"/>)}
        </mask>
      </defs>
      <image href={src} width={width} height={height}/>
      {hex && <image href={src} width={width} height={height} filter={`url(#${id})`} mask={`url(#${id}-wood)`}/>}
    </svg>;
  }
  return <>
    {hex && <svg width="0" height="0" aria-hidden="true" style={{position:'absolute'}}><defs><filter id={id} colorInterpolationFilters="sRGB"><feColorMatrix type="matrix" values={matrix}/></filter></defs></svg>}
    <img src={src} alt={alt} className={className} style={hex?{filter:`url(#${id})`}:undefined}/>
  </>;
}
