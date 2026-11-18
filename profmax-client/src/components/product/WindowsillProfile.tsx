import forms from '../../data/windowsills.published.json';
import styles from './WindowsillProfile.module.css';
export default function WindowsillProfile({name}:{name:string}) {
 const model=forms.find(item=>item.name===name);if(!model)return null;
 return <section className={styles.profile} aria-label="Форма підвіконня"><h2>Форма переднього краю</h2><p>{model.shape}</p>{model.shapes.length>0&&<><p className={styles.hint}>Варіанти капіноса Alber. Виконання та вартість уточнює менеджер.</p><div className={styles.shapes}>{model.shapes.map(shape=><figure key={shape.name}><img src={shape.image} alt={shape.name} loading="lazy"/><figcaption>{shape.name}</figcaption></figure>)}</div></>}</section>;
}
