import React from 'react';
import {OffthreadVideo, staticFile} from 'remotion';

import {Titles, TitleSpec} from '../components/Titles';

export const Cinematic: React.FC<{src: string; plateTitles?: TitleSpec[]}> = ({src, plateTitles}) => (
  <><OffthreadVideo src={staticFile(src)} muted style={{width: '100%', height: '100%'}} />{plateTitles && <Titles titles={plateTitles} />}</>
);
