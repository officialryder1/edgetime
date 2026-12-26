'use client'

import { useState } from 'react'
import { ChoiceSetting, DateTimeSetting, SelectSetting, SettingRow, SwitchSetting, TextSetting } from '@/components/competitions/details-fields'
import { AGE_RULES } from '@/lib/events'

/** The days belong together: a new first day is only right with its last day, so they save as one. */
export function DatesRow() {
  return (
    <SettingRow label="Days and times" hint="Use the time at the venue. EdgeTime shows every time in the venue’s time zone.">
      <div className="grid gap-4">
        <DateTimeSetting label="Starts" dateName="startDate" timeName="startTime" />
        <DateTimeSetting label="Finishes" dateName="endDate" timeName="endTime" />
      </div>
    </SettingRow>
  )
}

export function AgeRow({ initial }: { initial: string }) {
  const [rule, setRule] = useState(initial)
  return (
    <SettingRow label="Count ages on" waitFor={{ name: 'ageCounted', value: 'date', needs: 'ageDate' }}>
      <ChoiceSetting name="ageCounted" options={AGE_RULES} onPick={setRule} />
      {rule === 'date' && (
        <div className="mt-3 sm:max-w-[16rem]">
          <TextSetting name="ageDate" type="date" aria-label="Your date" />
        </div>
      )}
    </SettingRow>
  )
}

/** How athletes and coaches sign up: until when, what the meet asks them, and whether requests are accepted by themselves. */
export function RegistrationRows() {
  return (
    <>
      <SettingRow
        label="Take requests"
        htmlFor="registrationOpen"
        hint="On opens every event below, off closes them all. Then open or close single events yourself. When off, you can still add athletes yourself and answer requests already sent."
      >
        <SwitchSetting name="registrationOpen" on="On, until it closes" off="Off" />
      </SettingRow>
      <SettingRow label="Closing time" hint="Leave the day empty to keep it open until the meet starts.">
        <DateTimeSetting label="Registration closes" dateName="closeDate" timeName="closeTime" />
      </SettingRow>
      <SettingRow label="Personal best" htmlFor="askPb" hint="The athlete’s best ever. They may leave it empty. Once accepted, it goes to the start lists.">
        <SwitchSetting name="askPb" on="Asked" off="Not asked" />
      </SettingRow>
      <SettingRow label="Season best" htmlFor="askSb" hint="The athlete’s best this year.">
        <SwitchSetting name="askSb" on="Asked" off="Not asked" />
      </SettingRow>
      <SettingRow label="Seed mark" htmlFor="askSeed" hint="What they expect to do. It decides heats and lanes before their bests do.">
        <SwitchSetting name="askSeed" on="Asked" off="Not asked" />
      </SettingRow>
      <SettingRow
        label="Accept requests"
        htmlFor="autoAccept"
        hint="By itself: whoever fits the event and meets its entry standard is entered at once. The others still wait for you on the Entries page. Requests already waiting stay there."
      >
        <SwitchSetting name="autoAccept" on="By itself" off="You accept or decline each one" />
      </SettingRow>
    </>
  )
}

export function CheckInRow() {
  return (
    <SettingRow label="Check-in" htmlFor="checkIn" hint="When on, helpers tick athletes off as they arrive, and only those who arrived go into the first start lists.">
      <SwitchSetting name="checkIn" on="On" off="Off" />
    </SettingRow>
  )
}

export function ScoreByRow() {
  return (
    <SettingRow label="Medals count for" htmlFor="scoreBy" hint="Pick the meet’s own teams when athletes compete for a state or school. You make them on the Teams page.">
      <SelectSetting
        name="scoreBy"
        options={[
          { value: 'clubs', label: 'Clubs' },
          { value: 'teams', label: 'The meet’s own teams' },
        ]}
      />
    </SettingRow>
  )
}
