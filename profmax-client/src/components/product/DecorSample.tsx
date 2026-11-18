import styles from './DecorSample.module.css';
export default function DecorSample({src,decor}:{src?:string|null;decor?:string}) {
  return src ? <span className={styles.sample}><img src={src} alt={`Зразок декору: ${decor ?? ''}`} loading="lazy" /><span>{decor}</span></span> : null;
}
