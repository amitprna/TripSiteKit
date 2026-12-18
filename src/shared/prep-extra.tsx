import { artUrl, fmt, hasArt, trip } from '../lib/data';
import { Icon } from './Icon';
import { Md } from './rich';

/** The hotel booking in one card: where it is, dates, breakfast, and nearest station/stop. */
export function HotelCard() {
  const h = trip.trip.places?.hotel;
  if (!h?.checkIn) return null;
  return (
    <div className="hotel-card card lift">
      {hasArt(h.art) && <img src={artUrl(h.art)!} alt="" className="hc-art" />}
      <div className="hc-body">
        <div className="ft-title">{h.name}</div>
        {h.address && (h.maps ? <a className="hc-addr" href={h.maps} target="_blank" rel="noopener"><Icon name="pin" size={14} /> {h.address} <Icon name="ext" size={12} /></a> : <span className="hc-addr"><Icon name="pin" size={14} /> {h.address}</span>)}
        <dl className="od-logistics hc-facts">
          <div className="lg-stay"><dt><i><Icon name="bed2" size={15} /></i> Check-in</dt><dd>{fmt.long(h.checkIn)}{h.checkInFrom ? `, from ${h.checkInFrom}` : ''}</dd></div>
          {h.checkOut && <div className="lg-stay"><dt><i><Icon name="undo" size={15} /></i> Check-out</dt><dd>{fmt.long(h.checkOut)}{h.checkOutBy ? `, by ${h.checkOutBy}` : ''}{h.nights ? ` · ${h.nights} nights` : ''}</dd></div>}
          {h.breakfast && <div className="lg-eat"><dt><i><Icon name="food" size={15} /></i> Breakfast</dt><dd>{h.breakfast}</dd></div>}
          {h.station && <div className="lg-go"><dt><i><Icon name="train" size={15} /></i> Access</dt><dd>{h.station}</dd></div>}
          {h.phone && <div className="lg-pass"><dt><i><Icon name="speech" size={15} /></i> Phone</dt><dd><a href={'tel:' + h.phone.replace(/\s/g, '')}>{h.phone}</a></dd></div>}
        </dl>
      </div>
    </div>
  );
}

/** Mobile data options for the trip. */
export function SimSection() {
  const s = trip.sim;
  if (!s) return null;
  return (
    <div className="sim">
      <p className="mk-intro">{s.intro}</p>
      <div className="sim-grid">
        {s.options.map((o: any) => (
          <div key={o.id} className={'sim-card card pad lift' + (o.best ? ' best' : '')}>
            <div className="sim-head">
              <span className={'tr-ic ' + (o.tone || 'blue')}><Icon name={o.icon || 'live'} size={16} /></span>
              <span><small>{o.when}</small><b>{o.name}</b></span>
              {o.best && <em className="tr-best">Best value</em>}
            </div>
            <div className="sim-price">{o.price}</div>
            <div className="sim-data"><Icon name="live" size={13} /> {o.data}</div>
            <ul className="sim-points">{o.points.map((x: string) => <li key={x}><Md text={x} /></li>)}</ul>
            {o.packs && (
              <div className="sim-packs" role="table" aria-label="Roaming packs">
                {o.packs.map((k: any) => (
                  <div key={k.who + k.pack} role="row" className="sim-pack">
                    <span role="cell"><b>{k.who}</b> {k.pack}</span>
                    <span role="cell">{k.days} · {k.data}</span>
                    <span role="cell" className="muted">{k.calls}{k.note ? ` · ${k.note}` : ''}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
      {s.tips && <ul className="tr-notes sim-tips">{s.tips.map((x: string) => <li key={x}><span className="tr-ic yellow sm"><Icon name="bulb" size={13} /></span><Md text={x} /></li>)}</ul>}
      {s.checked && <p className="muted small">{s.checked}</p>}
    </div>
  );
}
