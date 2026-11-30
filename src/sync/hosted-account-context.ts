import { createContext } from 'react';
import { HOSTED_WEB } from '../config/hosted-web';

export const HostedAccountVerifiedContext = createContext(!HOSTED_WEB);
