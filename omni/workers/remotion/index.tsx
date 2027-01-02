import React from 'react'
import { Composition, Still, registerRoot } from 'remotion'
import { ClaudeSkills, Cover } from './ClaudeSkills'
import { Generic, type GenericProps } from './Generic'
import { Template, type TemplateProps } from './Templates'
registerRoot(() => <>
  <Composition id="ClaudeSkills" component={ClaudeSkills} width={1080} height={1920} fps={30} durationInFrames={900} defaultProps={{ silent: false }} />
  <Still id="Cover" component={Cover} width={1080} height={1920} />
  <Composition id="Generic" component={Generic} width={1080} height={1920} fps={30} durationInFrames={300} defaultProps={{ scenes: [{ start: 0, end: 10, layout: 'statement', text: 'Trinity' }], images: [] } as GenericProps}
    calculateMetadata={({ props }) => ({ durationInFrames: Math.round(props.scenes.at(-1)!.end * 30) })} />
  <Composition id="Template" component={Template} width={1080} height={1920} fps={30} durationInFrames={180} defaultProps={{ id: 'posters', seconds: 6, words: ['Small signs,', 'BIG IDEAS'], pics: [], items: [] } as TemplateProps}
    calculateMetadata={({ props }) => ({ durationInFrames: Math.round(props.seconds * 30) })} />
</>)
