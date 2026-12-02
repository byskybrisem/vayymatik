import React from 'react';
import {AbsoluteFill, Composition, registerRoot, useCurrentFrame} from 'remotion';

const Fixture: React.FC = () => {
  const f = useCurrentFrame();
  React.useLayoutEffect(() => {
    if (f===3 || f===9) console.warn('[OVERFLOW] '+JSON.stringify({frame:f,kind:'fixture'}));
  },[f]);
  return <AbsoluteFill style={{backgroundColor:'white',color:'black'}}>{f}</AbsoluteFill>;
};
registerRoot(()=><Composition id="AuditFixture" component={Fixture} durationInFrames={13} width={320} height={240} fps={30}/>);
