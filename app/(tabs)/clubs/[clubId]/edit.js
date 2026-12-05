import { Picker } from '@react-native-picker/picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import ScreenHeader from '@/components/ui/ScreenHeader';
import SelectableChip from '@/components/ui/SelectableChip';
import { clubRegisterTypes } from '@/constants/clubConstants';
import { clubsApi, regionApi } from '@/lib/api/api';
import {
  CLUB_EDIT_MAX_GUNGU,
  CLUB_EDIT_ROLE,
  buildClubEditForm,
  buildClubUpdatePayload,
  validateClubEditForm,
} from '@/lib/util/clubUtils';
import { extractData, extractList } from '@/lib/util/responseUtils';
import { colors } from '@/styles/colors';
import { base, tokens } from '@/styles/style';

export default function ClubEditScreen() {
  const { clubId } = useLocalSearchParams();
  const resolvedId = Array.isArray(clubId) ? clubId[0] : clubId;
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [canEdit, setCanEdit] = useState(false);
  const [initial, setInitial] = useState(null);
  const [form, setForm] = useState(null);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const [sidoOptions, setSidoOptions] = useState([]);
  const [gunguOptions, setGunguOptions] = useState([]);
  const [isGunguLoading, setIsGunguLoading] = useState(false);
  const [regionError, setRegionError] = useState('');

  const load = useCallback(async () => {
    if (!resolvedId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError('');
    try {
      const [clubResponse, sidoResponse] = await Promise.all([
        clubsApi.getClub(resolvedId),
        regionApi.getSidoList().catch(() => null),
      ]);
      const club = extractData(clubResponse);
      const role = String(club?.membership_role || club?.my_role || '').toUpperCase();
      setCanEdit(role === CLUB_EDIT_ROLE);
      const next = buildClubEditForm(club);
      setInitial(next);
      setForm(next);
      setSidoOptions(sidoResponse ? extractList(sidoResponse) : []);
      if (!sidoResponse) setRegionError('시/도 목록을 불러오지 못했습니다.');
    } catch (e) {
      setLoadError(e?.message || '클럽 정보를 불러올 수 없습니다.');
    } finally {
      setLoading(false);
    }
  }, [resolvedId]);

  useEffect(() => {
    load();
  }, [load]);

  const sidoCode = form?.sidoCode || '';
  useEffect(() => {
    let active = true;
    if (!sidoCode) {
      setGunguOptions([]);
      return () => {
        active = false;
      };
    }
    (async () => {
      try {
        setIsGunguLoading(true);
        const list = extractList(await regionApi.getGunguList(sidoCode));
        if (active) setGunguOptions(list);
      } catch {
        if (active) {
          setGunguOptions([]);
          setRegionError('시/군/구 목록을 불러오지 못했습니다.');
        }
      } finally {
        if (active) setIsGunguLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [sidoCode]);

  const setField = useCallback(
    (key) => (value) => {
      setForm((prev) => ({ ...prev, [key]: value }));
      setErrors((prev) => ({ ...prev, [key]: '' }));
    },
    []
  );

  const handleSidoChange = useCallback((value) => {
    // 시/도를 바꾸면 이전 시/군/구는 맞지 않으므로 비운다(불러온 직후에는 비우지 않는다).
    setForm((prev) => (prev.sidoCode === String(value) ? prev : { ...prev, sidoCode: String(value), gunguCodes: [] }));
    setErrors((prev) => ({ ...prev, sido_code: '', gungu_codes: '' }));
  }, []);

  const handleToggleGungu = useCallback((code) => {
    const key = String(code);
    setForm((prev) => {
      const selected = prev.gunguCodes.includes(key);
      if (!selected && prev.gunguCodes.length >= CLUB_EDIT_MAX_GUNGU) return prev;
      return {
        ...prev,
        gunguCodes: selected ? prev.gunguCodes.filter((c) => c !== key) : [...prev.gunguCodes, key],
      };
    });
    setErrors((prev) => ({ ...prev, gungu_codes: '' }));
  }, []);

  const payload = useMemo(
    () => (form && initial ? buildClubUpdatePayload(form, initial) : {}),
    [form, initial]
  );
  const dirty = Object.keys(payload).length > 0;

  const handleSave = useCallback(async () => {
    if (!form || !dirty) return;
    const nextErrors = validateClubEditForm(form, initial);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    setSaving(true);
    try {
      await clubsApi.updateClub(resolvedId, payload);
      setInitial(form);
      Alert.alert('저장 완료', '클럽 정보가 저장되었습니다.', [
        { text: '확인', onPress: () => router.back() },
      ]);
    } catch (e) {
      const message = e?.message || e?.detail || '저장에 실패했습니다.';
      if (String(message).includes('클럽 이름')) {
        setErrors((prev) => ({ ...prev, name: message }));
      } else {
        Alert.alert('오류', message);
      }
    } finally {
      setSaving(false);
    }
  }, [form, initial, dirty, payload, resolvedId, router]);

  const selectedSidoName = useMemo(() => {
    const match = sidoOptions.find((option) => String(option.code) === String(sidoCode));
    return match?.name || '';
  }, [sidoOptions, sidoCode]);

  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <ScreenHeader title="클럽 정보 수정" />
        <View style={styles.stateRow}>
          <ActivityIndicator size="small" color={colors.primary[600]} />
          <Text style={styles.stateText}>불러오는 중…</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (loadError || !form) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <ScreenHeader title="클럽 정보 수정" />
        <Text style={styles.errorText}>{loadError || '클럽을 찾을 수 없습니다.'}</Text>
      </SafeAreaView>
    );
  }

  if (!canEdit) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <ScreenHeader title="클럽 정보 수정" />
        <ScrollView contentContainerStyle={styles.container}>
          <Card style={styles.card}>
            <Text style={styles.bodyText}>클럽 정보는 리더만 수정할 수 있습니다.</Text>
          </Card>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScreenHeader title="클럽 정보 수정" />
      <ScrollView contentContainerStyle={styles.container}>
        <Card style={styles.card}>
          <View style={styles.fieldGroup}>
            <Text style={styles.label}>클럽명</Text>
            <TextInput
              value={form.name}
              onChangeText={setField('name')}
              placeholder="클럽명을 입력하세요"
              style={[styles.input, errors.name && styles.inputError]}
              placeholderTextColor={colors.neutral[400]}
            />
            {errors.name ? <Text style={styles.errorText}>{errors.name}</Text> : null}
          </View>

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>클럽 타입</Text>
            <View style={styles.chipRow}>
              {clubRegisterTypes.map((type) => (
                <SelectableChip
                  key={type.id}
                  label={type.label}
                  selected={form.type === type.id}
                  onPress={() => setField('type')(type.id)}
                  styles={styles}
                />
              ))}
            </View>
          </View>

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>클럽 설명</Text>
            <TextInput
              value={form.description}
              onChangeText={setField('description')}
              placeholder="클럽 소개글을 입력하세요"
              style={[styles.input, styles.textArea]}
              multiline
              placeholderTextColor={colors.neutral[400]}
            />
          </View>

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>활동 지역 (시/도)</Text>
            <View style={styles.selectBox}>
              <Text style={styles.selectText}>{selectedSidoName || '시/도를 선택하세요'}</Text>
              <Text style={styles.selectArrow}>▼</Text>
              <Picker
                selectedValue={sidoCode}
                onValueChange={handleSidoChange}
                mode="dialog"
                style={styles.hiddenPicker}
                dropdownIconColor="transparent"
              >
                <Picker.Item label="시/도를 선택하세요" value="" />
                {sidoOptions.map((option) => (
                  <Picker.Item key={option.code} label={option.name} value={String(option.code)} />
                ))}
              </Picker>
            </View>
            {errors.sido_code ? <Text style={styles.errorText}>{errors.sido_code}</Text> : null}
            {regionError ? <Text style={styles.errorText}>{regionError}</Text> : null}
          </View>

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>시/군/구 (1~{CLUB_EDIT_MAX_GUNGU}개)</Text>
            <View style={[styles.input, styles.textArea]}>
              {isGunguLoading ? (
                <View style={styles.loadingRow}>
                  <ActivityIndicator size="small" color={colors.primary[600]} />
                  <Text style={styles.helperText}>시/군/구 목록을 불러오는 중...</Text>
                </View>
              ) : sidoCode ? (
                <View style={styles.chipRow}>
                  {gunguOptions.map((option) => (
                    <SelectableChip
                      key={option.code}
                      label={option.name}
                      selected={form.gunguCodes.includes(String(option.code))}
                      onPress={() => handleToggleGungu(option.code)}
                      styles={styles}
                    />
                  ))}
                </View>
              ) : (
                <Text style={styles.helperText}>시/도를 먼저 선택해주세요.</Text>
              )}
            </View>
            {errors.gungu_codes ? <Text style={styles.errorText}>{errors.gungu_codes}</Text> : null}
          </View>

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>예상 멤버 수</Text>
            <TextInput
              value={form.memberCount}
              onChangeText={setField('memberCount')}
              placeholder="예: 20"
              keyboardType="numeric"
              style={[styles.input, errors.memberCount && styles.inputError]}
              placeholderTextColor={colors.neutral[400]}
            />
            {errors.memberCount ? <Text style={styles.errorText}>{errors.memberCount}</Text> : null}
          </View>

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>대표 연락처</Text>
            <TextInput
              value={form.contact}
              onChangeText={(value) => setField('contact')(String(value ?? '').replace(/\D/g, '').slice(0, 11))}
              placeholder="01012345678"
              keyboardType="numeric"
              maxLength={11}
              style={[styles.input, errors.contact && styles.inputError]}
              placeholderTextColor={colors.neutral[400]}
            />
            {errors.contact ? <Text style={styles.errorText}>{errors.contact}</Text> : null}
          </View>

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>추가 안내</Text>
            <TextInput
              value={form.additionalInfo}
              onChangeText={setField('additionalInfo')}
              placeholder="가입 안내, 회비 안내 등을 적어주세요"
              style={[styles.input, styles.textArea]}
              multiline
              placeholderTextColor={colors.neutral[400]}
            />
          </View>
        </Card>

        <Button variant="primary" size="lg" onPress={handleSave} disabled={!dirty || saving}>
          {saving ? '저장 중…' : '저장'}
        </Button>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: base.safeAreaNeutral,
  container: base.containerLg,
  card: base.formScreenCard,
  fieldGroup: base.formFieldGroup,
  label: base.labelSm,
  input: base.formInput,
  inputError: base.formInputError,
  errorText: base.formErrorText,
  textArea: base.formTextArea,
  chipRow: { ...base.chipRow, marginTop: tokens.spacing.xxs },
  chip: base.chipBase,
  chipActive: base.chipBaseActive,
  chipText: base.chipBaseText,
  chipTextActive: base.chipBaseTextActive,
  selectBox: base.selectBox,
  selectText: base.selectBoxText,
  selectArrow: base.selectBoxArrow,
  hiddenPicker: base.hiddenPicker,
  helperText: base.formHelperText,
  loadingRow: base.loadingRow,
  stateRow: base.stateRow,
  stateText: base.stateText,
  bodyText: {
    fontSize: tokens.font.sm,
    color: colors.neutral[700],
  },
});
