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
        <DateTimeSetting label="Registration closes" dateName="closeDate" timeName="closeTime" hint="Leave the day empty to keep it open until the meet starts." />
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

export function RegistrationRow() {
  return (
    <SettingRow
      label="Registration"
      htmlFor="registrationOpen"
      hint="When off, athletes and coaches cannot ask to enter, even before the closing day. You can still add athletes yourself and answer requests already sent."
    >
      <SwitchSetting name="registrationOpen" on="On, until it closes" off="Off" />
    </SettingRow>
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
