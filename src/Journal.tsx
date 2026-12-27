import { useState } from 'react'
import { Beef, Droplets, Flame, Pencil, Plus, Trash2, Utensils } from 'lucide-react'
import { mealTotals } from './engine'
import { pretty } from './dates'
import { formatWeight, kg, meals, type Meal } from './model'
import { WeightField } from './Profile'
import { Choices, DateControl, Heading, SheetFrame, useApp } from './ui'

export function WeightLog({ day }: { day: string }) {
  const {
    data: {
      profile: { unit },
      weights,
    },
    update,
    open,
    toast,
    today,
  } = useApp()
  const [date, setDate] = useState(day)
  const valueOn = (d: string) => (weights[d] ? String(formatWeight(weights[d], unit)) : '')
  const [value, setValue] = useState(valueOn(day))
  const [removing, setRemoving] = useState(false)
  function save(remove: boolean) {
    const edited = { ...weights }
    if (remove) delete edited[date]
    else edited[date] = kg(+value, unit)
    update({ weights: edited })
    open(null)
    toast(remove ? 'Weight entry removed' : 'Weight saved · ' + pretty(date))
  }
  return (
    <SheetFrame title="Log weight">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          save(false)
        }}
      >
        <div className="form-body">
          <label className="field">
            Date
            <input
              type="date"
              value={date}
              max={today}
              min="1900-01-01"
              required
              onChange={(e) => {
                setDate(e.target.value)
                setValue(valueOn(e.target.value))
                setRemoving(false)
              }}
            />
          </label>
          <WeightField label="Body weight" value={value} change={setValue} unit={unit} required />
          {weights[date] && (
            <button
              type="button"
              className="link danger"
              onClick={() => (removing ? save(true) : setRemoving(true))}
            >
              <Trash2 size={16} />
              {removing ? 'Confirm removal' : 'Remove entry'}
            </button>
          )}
        </div>
        <div className="sheet-foot">
          <button className="primary">Save weight</button>
        </div>
      </form>
    </SheetFrame>
  )
}

export function WaterLog({ day }: { day: string }) {
  const {
    data: { water },
    update,
    open,
    toast,
  } = useApp()
  const [amount, setAmount] = useState('250')
  const [edit, setEdit] = useState(false)
  const total = water[day] ?? 0
  return (
    <SheetFrame title="Water intake">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          const next = +amount + (edit ? 0 : total)
          update({ water: { ...water, [day]: next } })
          open(null)
          toast('Water saved · ' + pretty(day))
        }}
      >
        <div className="form-body">
          <div className="line water">
            <h3>
              {pretty(day)} · {total.toLocaleString('en-US')} ml
            </h3>
            <button
              className="link"
              type="button"
              onClick={() => {
                setAmount(edit ? '250' : String(total))
                setEdit(!edit)
              }}
            >
              {edit ? 'Add water' : 'Edit total'}
            </button>
          </div>
          <label className="field">
            {edit ? 'Daily total (ml)' : 'Amount to add (ml)'}
            <input
              type="number"
              min={edit ? 0 : 1}
              max={edit ? 50000 : 50000 - total}
              required
              inputMode="numeric"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </label>
          {!edit && (
            <Choices
              label="Quick amounts"
              items={[150, 250, 350, 500]}
              value={Number(amount)}
              change={(v) => setAmount(String(v))}
              name={(v) => v + ' ml'}
            />
          )}
        </div>
        <div className="sheet-foot">
          <button className="primary">{edit ? 'Save total' : 'Add water'}</button>
        </div>
      </form>
    </SheetFrame>
  )
}

export function MealLog({ day, entry }: { day: string; entry?: Meal }) {
  const { data, update, open, toast, today } = useApp()
  const [date, setDate] = useState(day)
  const [type, setType] = useState(entry?.type ?? meals[0])
  const [name, setName] = useState(entry?.name ?? '')
  const [kcal, setKcal] = useState(entry ? String(entry.kcal) : '')
  const [protein, setProtein] = useState(entry ? String(entry.protein) : '')
  const [removing, setRemoving] = useState(false)
  const recent = data.meals
    .filter((m, i, all) => i === all.findIndex((n) => n.name === m.name))
    .slice(0, 4)
  function save(remove = false) {
    const rest = data.meals.filter((m) => m.id !== entry?.id)
    const meal = {
      id: entry?.id ?? crypto.randomUUID(),
      day: date,
      type,
      name: name.trim(),
      kcal: +kcal,
      protein: +protein,
    }
    update({ meals: remove ? rest : [meal, ...rest] })
    open(null)
    toast(remove ? 'Meal removed' : 'Meal saved · ' + pretty(date))
  }
  return (
    <SheetFrame title={entry ? 'Edit meal' : 'Log meal'}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (name.trim()) save()
        }}
      >
        <div className="form-body">
          <label className="field">
            Date
            <input
              type="date"
              required
              min="1900-01-01"
              value={date}
              max={today}
              onChange={(e) => setDate(e.target.value)}
            />
          </label>
          <Choices label="Meal type" items={meals} value={type} change={setType} />
          <label className="field">
            Meal or food
            <input
              type="text"
              placeholder="e.g. Chicken rice bowl"
              required
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          {!entry && !!recent.length && (
            <div className="stack tight">
              <p>Reuse a recent meal</p>
              <div className="filters">
                {recent.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setName(m.name)
                      setKcal(String(m.kcal))
                      setProtein(String(m.protein))
                    }}
                  >
                    {m.name}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="pair">
            <label className="field">
              Calories (kcal)
              <input
                type="number"
                inputMode="numeric"
                required
                min={0}
                max={30000}
                value={kcal}
                onChange={(e) => setKcal(e.target.value)}
              />
            </label>
            <label className="field">
              Protein (g)
              <input
                type="number"
                placeholder="Optional"
                inputMode="decimal"
                step="0.1"
                min={0}
                max={2000}
                value={protein}
                onChange={(e) => setProtein(e.target.value)}
              />
            </label>
          </div>
          {entry && (
            <button
              type="button"
              className="link danger"
              onClick={() => (removing ? save(true) : setRemoving(true))}
            >
              <Trash2 size={16} />
              {removing ? 'Confirm removal' : 'Remove meal'}
            </button>
          )}
        </div>
        <div className="sheet-foot">
          <button className="primary" disabled={!name.trim()}>
            Save meal
          </button>
        </div>
      </form>
    </SheetFrame>
  )
}

export function Nutrition() {
  const { data, today, open } = useApp()
  const [chosen, setChosen] = useState('')
  const day = chosen || today
  const { kcal, protein } = mealTotals(data.meals, day)
  const entries = data.meals.filter((m) => m.day === day)
  return (
    <>
      <section>
        <Heading art="potions" action={<DateControl day={day} change={setChosen} />}>
          Nutrition
        </Heading>
        <div className="stats">
          <div className="panel meal">
            <span className="square">
              <Flame />
            </span>
            <strong>
              {kcal.toLocaleString('en-US')} <small>kcal</small>
            </strong>
            Calories eaten
          </div>
          <div className="panel protein">
            <span className="square">
              <Beef />
            </span>
            <strong>
              {protein} <small>g</small>
            </strong>
            Protein logged
          </div>
          <button className="panel water" onClick={() => open({ kind: 'water', day })}>
            <span className="square">
              <Droplets />
            </span>
            <strong>
              {(data.water[day] || 0).toLocaleString('en-US')} <small>ml</small>
            </strong>
            Water intake
            <Plus size={19} />
          </button>
        </div>
      </section>
      <section>
        <Heading
          action={
            <button className="primary small" onClick={() => open({ kind: 'meal', day })}>
              <Plus size={17} />
              Log meal
            </button>
          }
        >
          Food diary
        </Heading>
        {entries.length ? (
          <div className="panel list">
            {meals.map((type) =>
              entries
                .filter((m) => m.type === type)
                .map((m) => (
                  <button
                    className="entry"
                    key={m.id}
                    onClick={() => open({ kind: 'meal', day, entry: m })}
                  >
                    <span className="square">
                      <Utensils />
                    </span>
                    <span className="grow">
                      <b>{m.name}</b>
                      <small>
                        {m.type} · {m.protein} g protein logged
                      </small>
                    </span>
                    <b>{m.kcal} kcal</b>
                    <Pencil size={16} />
                  </button>
                )),
            )}
          </div>
        ) : (
          <div className="panel empty">
            <Utensils />
            No meals logged for {pretty(day)}.
          </div>
        )}
      </section>
    </>
  )
}
