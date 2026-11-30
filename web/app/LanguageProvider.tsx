'use client';
import {createContext,useContext,useEffect,useState,type ReactNode} from 'react';
import {language,languages,locale,type Language} from '../lib/language';
import {dictionary} from '../lib/translations';
const Context=createContext({lang:'pt' as Language,setLang:(_l:Language)=>{}});
export function LanguageProvider({children}:{children:ReactNode}){const [lang,change]=useState<Language>('pt');useEffect(()=>{const q=new URLSearchParams(window.location.search).get('lang');let saved:string|null=null;try{saved=localStorage.getItem('plagia-language')}catch{}change(language(q||saved||navigator.language.split('-')[0]));},[]);useEffect(()=>{document.documentElement.lang=locale(lang)},[lang]);function setLang(l:Language){change(l);try{localStorage.setItem('plagia-language',l)}catch{}}return <Context.Provider value={{lang,setLang}}>{children}</Context.Provider>}
export function useLanguage(){const {lang,setLang}=useContext(Context);return {lang,setLang,locale:locale(lang),t:(s:string)=>lang==='pt'?s:dictionary[s]?.[lang==='en'?0:1]||s}}
export function LanguageSelect(){const {lang,setLang,t}=useLanguage();return <label className="language-select"><span>{t('Idioma')}</span><select aria-label={t('Idioma')} value={lang} onChange={e=>setLang(language(e.target.value))}>{languages.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select></label>}
export function ReportLanguage({value,onChange}:{value:Language;onChange:(l:Language)=>void}){const {t}=useLanguage();return <label className="language-select report-language"><span>{t('Idioma do relatório PDF')}</span><select value={value} onChange={e=>onChange(language(e.target.value))}>{languages.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select></label>}
