import { useState } from 'react';
import { trip } from '../lib/data';
import { Icon } from './Icon';
import { Rich } from './rich';
import { Reveal } from './widgets';

type Dish = {
  id: string; name: string; cat: string; meal: string; veg: boolean; what: string; where: string; area: string;
  place?: string; cost: string; know?: string; from: string; photo?: string;
};
type Food = {
  kicker?: string; heading?: string; intro: string; cats: [string, string][]; meals: [string, string, string][]; items: Dish[];
  comfort?: { title?: string; note: string; list: { name: string; area: string; from: string; cost: string }[] };
  tips?: string[]; words?: [string, string][];
};

function Veg() { return <span className="food-veg" title="Vegetarian">Veg</span>; }
function Photo({ d, className = '' }: { d: Dish; className?: string }) {
  return d.photo
    ? <img src={d.photo} alt={d.name} className={'food-img ' + className} loading="lazy" decoding="async" referrerPolicy="no-referrer" />
    : <div className={'food-img food-noimg ' + className}><Icon name="food" size={28} /></div>;
}
function Facts({ d, know = true }: { d: Dish; know?: boolean }) {
  return (
    <>
      <div className="food-where"><Icon name="pin" size={14} /><span><b>{d.where}</b> · {d.area}</span></div>
      <div className="opt-time hl food-time"><Icon name="walk" size={14} className="ic" /><span><b>{d.from}</b> from base</span></div>
      <div className="food-cost"><Icon name="cash" size={14} /><span>{d.cost}</span></div>
      {know && d.know && <p className="food-know"><Icon name="bulb" size={14} /><span><Rich>{d.know}</Rich></span></p>}
    </>
  );
}
const Title = ({ d }: { d: Dish }) => <div className="food-name">{d.name}{d.veg && <Veg />}</div>;

function Tiles({ list }: { list: Dish[] }) {
  return (
    <div className="food-grid">
      {list.map((d, i) => (
        <Reveal key={d.id} className="food-tile card" delay={Math.min(i, 6) * 0.03}>
          <Photo d={d} />
          <div className="food-body"><Title d={d} /><p className="food-what">{d.what}</p><Facts d={d} /></div>
        </Reveal>
      ))}
    </div>
  );
}

function ByMeal({ list, meals }: { list: Dish[]; meals: [string, string, string][] }) {
  return (
    <div className="food-meals">
      {meals.map(([k, label, sub]) => {
        const rows = list.filter((d) => d.meal === k);
        if (!rows.length) return null;
        return (
          <section key={k} className="food-meal">
            <Reveal className="food-meal-h"><b>{label}</b><span>{sub}</span></Reveal>
            <Tiles list={rows} />
          </section>
        );
      })}
    </div>
  );
}

export function FoodPage() {
  const food = trip.food as Food | undefined;
  const [filter, setFilter] = useState('all');
  if (!food) return <section className="page food"><div className="card pad muted">No food guide added yet.</div></section>;
  const list = food.items.filter((d) => filter === 'all' || (filter === 'veg' ? d.veg : d.cat === filter));
  const filters: [string, string][] = [['all', 'All'], ['veg', 'Vegetarian'], ...food.cats];
  return (
    <section className="page food">
      <Reveal className="page-head">
        <div className="kicker">{food.kicker || '🍽️ Food to try'}</div>
        <h1 className="page-title">{food.heading || `What to eat in ${trip.trip.city}, and where`}</h1>
        <p className="muted">{food.intro}</p>
      </Reveal>
      <div className="food-filters">
        {filters.map(([k, l]) => <button key={k} className={'chip' + (k === filter ? ' strong' : '')} onClick={() => setFilter(k)}>{k === 'veg' && <i className="food-dot" />}{l}</button>)}
      </div>
      <ByMeal key={filter} list={list} meals={food.meals} />

      {(food.tips?.length || food.words?.length) && (
        <>
          <Reveal><h2 className="sec-title">💡 Good to know</h2></Reveal>
          <Reveal className="card pad">
            {food.tips && <ul className="food-tips">{food.tips.map((x) => <li key={x}><Rich>{x}</Rich></li>)}</ul>}
            {food.words && food.words.length > 0 && (
              <>
                <div className="food-words-h">Words on the menu</div>
                <dl className="mk-terms">{food.words.map(([w, en]) => <div key={w}><dt>{w}</dt><dd>{en}</dd></div>)}</dl>
              </>
            )}
          </Reveal>
        </>
      )}

      {food.comfort && (
        <>
          <Reveal><h2 className="sec-title">{food.comfort.title || '🍛 Comfort food near the hotel'}</h2></Reveal>
          <Reveal className="card pad">
            <p className="muted food-ind-note">{food.comfort.note}</p>
            <ul className="food-ind">
              {food.comfort.list.map((r) => (
                <li key={r.name}><b>{r.name}</b><span>{r.area}</span><span className="food-ind-t"><Icon name="walk" size={13} /> {r.from}</span><span>{r.cost}</span></li>
              ))}
            </ul>
          </Reveal>
        </>
      )}
    </section>
  );
}
