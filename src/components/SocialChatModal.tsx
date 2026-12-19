import React, { useEffect, useRef, useState } from 'react';
import {
  Image,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import type { Session } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { aspectTheme } from '../aspectTheme';

interface Profile {
  id: string;
  handle: string;
  display_name: string;
  role: 'user' | 'creator' | 'moderator';
  age_verified: boolean;
}

interface ChatMessage {
  id: string;
  sender_id: string;
  receiver_id: string | null;
  group_id: string | null;
  reply_to_message_id: string | null;
  body: string;
  image_path: string | null;
  created_at: string;
}

interface ChatGroup {
  id: string;
  name: string;
  created_by: string;
  created_at: string;
}

interface MessageRead {
  message_id: string;
  user_id: string;
  read_at: string;
}

interface MessageReaction {
  message_id: string;
  user_id: string;
  emoji: string;
}

type RetentionOption = 'off' | '24h' | '7d';
const REACTION_OPTIONS = ['❤️', '😂', '👍', '😮'] as const;

interface SocialChatModalProps {
  visible: boolean;
  onClose: () => void;
  prefillMessage?: {
    id: string;
    label: string;
    text: string;
    } | null;
}
