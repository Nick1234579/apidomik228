import React, { useState } from 'react';
import { View, Text, ScrollView, StyleSheet, TouchableOpacity, SafeAreaView } from 'react-native';
import { useTheme } from '../theme/useTheme';

type Tab = 'privacy' | 'terms';

const LegalScreen: React.FC = () => {
  const { colors } = useTheme();
  const [tab, setTab] = useState<Tab>('privacy');

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: colors.bg }]}>
      {/* Tabs */}
      <View style={[styles.tabRow, { borderBottomColor: colors.border }]}>
        <TouchableOpacity
          style={[styles.tabBtn, tab === 'privacy' && { borderBottomColor: colors.honey, borderBottomWidth: 2 }]}
          onPress={() => setTab('privacy')}
        >
          <Text style={[styles.tabText, { color: tab === 'privacy' ? colors.honey : colors.textMuted }]}>
            Конфиденциальность
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tabBtn, tab === 'terms' && { borderBottomColor: colors.honey, borderBottomWidth: 2 }]}
          onPress={() => setTab('terms')}
        >
          <Text style={[styles.tabText, { color: tab === 'terms' ? colors.honey : colors.textMuted }]}>
            Условия
          </Text>
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
        {tab === 'privacy' ? <PrivacyPolicy colors={colors} /> : <TermsOfService colors={colors} />}
      </ScrollView>
    </SafeAreaView>
  );
};

const Section: React.FC<{ title: string; children: React.ReactNode; colors: any }> = ({ title, children, colors }) => (
  <View style={styles.section}>
    <Text style={[styles.sectionTitle, { color: colors.text }]}>{title}</Text>
    {children}
  </View>
);

const P: React.FC<{ children: React.ReactNode; colors: any }> = ({ children, colors }) => (
  <Text style={[styles.paragraph, { color: colors.text }]}>{children}</Text>
);

const PrivacyPolicy: React.FC<{ colors: any }> = ({ colors }) => (
  <>
    <Text style={[styles.heading, { color: colors.text }]}>Политика конфиденциальности</Text>
    <Text style={[styles.date, { color: colors.textMuted }]}>Дата вступления в силу: 28 марта 2026</Text>

    <Section title="1. Какие данные мы собираем" colors={colors}>
      <P colors={colors}>При регистрации мы собираем: имя, фамилию, адрес электронной почты. При использовании приложения мы также обрабатываем: сообщения, изображения, аватар профиля, информацию о себе (био).</P>
    </Section>

    <Section title="2. Как мы используем данные" colors={colors}>
      <P colors={colors}>Ваши данные используются исключительно для обеспечения работы мессенджера: доставки сообщений, отображения профилей пользователей, push-уведомлений и модерации контента.</P>
    </Section>

    <Section title="3. Хранение данных" colors={colors}>
      <P colors={colors}>Данные хранятся на защищённых серверах. Сообщения и файлы хранятся в зашифрованном виде. Мы не продаём и не передаём ваши данные третьим лицам.</P>
    </Section>

    <Section title="4. Права пользователя" colors={colors}>
      <P colors={colors}>Вы можете в любой момент: изменить данные профиля, удалить свой аккаунт и все связанные данные через настройки приложения, заблокировать других пользователей.</P>
    </Section>

    <Section title="5. Файлы и изображения" colors={colors}>
      <P colors={colors}>Загруженные изображения (аватары, фото в чатах) хранятся в защищённом облачном хранилище и доступны только участникам соответствующего чата.</P>
    </Section>

    <Section title="6. Push-уведомления" colors={colors}>
      <P colors={colors}>Мы отправляем push-уведомления о новых сообщениях. Вы можете отключить их в настройках вашего устройства.</P>
    </Section>

    <Section title="7. Модерация" colors={colors}>
      <P colors={colors}>Модераторы могут просматривать жалобы пользователей и принимать меры в отношении нарушителей. Содержимое сообщений просматривается только при поступлении жалобы.</P>
    </Section>

    <Section title="8. Изменения политики" colors={colors}>
      <P colors={colors}>Мы можем обновлять данную политику. О существенных изменениях мы уведомим через приложение.</P>
    </Section>

    <Section title="9. Контакты" colors={colors}>
      <P colors={colors}>По вопросам конфиденциальности обращайтесь к администрации через приложение.</P>
    </Section>
  </>
);

const TermsOfService: React.FC<{ colors: any }> = ({ colors }) => (
  <>
    <Text style={[styles.heading, { color: colors.text }]}>Условия использования</Text>
    <Text style={[styles.date, { color: colors.textMuted }]}>Дата вступления в силу: 28 марта 2026</Text>

    <Section title="1. Общие положения" colors={colors}>
      <P colors={colors}>Используя приложение АПИ-Домик, вы соглашаетесь с настоящими условиями. Если вы не согласны — прекратите использование приложения.</P>
    </Section>

    <Section title="2. Регистрация" colors={colors}>
      <P colors={colors}>Для использования приложения необходимо зарегистрироваться, указав достоверные данные. Вы несёте ответственность за сохранность своего аккаунта.</P>
    </Section>

    <Section title="3. Правила поведения" colors={colors}>
      <P colors={colors}>Запрещается:{'\n'}- Рассылка спама и рекламы{'\n'}- Оскорбления, угрозы, дискриминация{'\n'}- Публикация незаконного или неприемлемого контента{'\n'}- Мошенничество и обман пользователей{'\n'}- Попытки обхода систем безопасности{'\n'}- Выдача себя за другого человека</P>
    </Section>

    <Section title="4. Модерация и санкции" colors={colors}>
      <P colors={colors}>Модераторы вправе: удалять сообщения, нарушающие правила; временно или навсегда блокировать аккаунты нарушителей. Жалобы рассматриваются в течение 24 часов.</P>
    </Section>

    <Section title="5. Контент пользователей" colors={colors}>
      <P colors={colors}>Вы сохраняете права на свой контент. Публикуя сообщения и изображения, вы предоставляете приложению право на их хранение и отображение другим пользователям.</P>
    </Section>

    <Section title="6. Ограничение ответственности" colors={colors}>
      <P colors={colors}>Администрация не несёт ответственности за контент, публикуемый пользователями. Приложение предоставляется «как есть» без гарантий бесперебойной работы.</P>
    </Section>

    <Section title="7. Возрастные ограничения" colors={colors}>
      <P colors={colors}>Приложение предназначено для пользователей старше 12 лет. Регистрируясь, вы подтверждаете соответствие этому требованию.</P>
    </Section>

    <Section title="8. Удаление аккаунта" colors={colors}>
      <P colors={colors}>Вы можете удалить свой аккаунт в любой момент через настройки профиля. При удалении все ваши данные будут безвозвратно удалены.</P>
    </Section>

    <Section title="9. Изменения условий" colors={colors}>
      <P colors={colors}>Мы оставляем за собой право изменять условия использования. Продолжая пользоваться приложением после изменений, вы принимаете новые условия.</P>
    </Section>
  </>
);

const styles = StyleSheet.create({
  flex: { flex: 1 },
  tabRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
  },
  tabBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 12,
  },
  tabText: {
    fontSize: 14,
    fontWeight: '600',
  },
  scroll: { flex: 1 },
  content: {
    padding: 20,
    paddingBottom: 40,
  },
  heading: {
    fontSize: 22,
    fontWeight: '800',
    marginBottom: 4,
  },
  date: {
    fontSize: 13,
    marginBottom: 20,
  },
  section: {
    marginBottom: 20,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 6,
  },
  paragraph: {
    fontSize: 15,
    lineHeight: 22,
  },
});

export default LegalScreen;
