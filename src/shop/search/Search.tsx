import React, { useCallback, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Keyboard, Platform, TextInputInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FlashList, FlashListRef } from '@shopify/flash-list';

import { EnlargedHeader, PillButton, Reward, SafeAreaView, Typography } from '../../_components';
import { useDebounce, useStatusAnnouncement } from '../../_hooks';
import { TRootStackNavigationProp, TRootStackRouteProp } from '../../_routing';
import { focusAccessibilityElement, hasOnlySupraLocalCardSystem } from '../../_utils';
import { useGetMe } from '../../profile/_queries/useGetMe';
import { RewardsSectionLoader } from '../_components/rewardsSection/RewardSection.loading';
import { TReward } from '../_models/reward';
import { useGetRewards } from '../_queries/useGetRewards';
import { initialFilters } from '../config';
import { RegionNotification } from './regionNotification/RegionNotification';
import * as Styled from './style';

type SearchTerm = {
  keyword: string;
  label: string;
};
const SEARCH_TERMS: SearchTerm[] = [
  { keyword: 'Zwembeurt', label: 'SHOP.SEARCH.SEARCH_TERMS.SWIMMING' },
  { keyword: 'Koffie', label: 'SHOP.SEARCH.SEARCH_TERMS.COFFEE' },
  { keyword: 'Boek', label: 'SHOP.SEARCH.SEARCH_TERMS.BOOK' },
  { keyword: 'Film', label: 'SHOP.SEARCH.SEARCH_TERMS.MOVIE' },
];

type TProps = {
  navigation: TRootStackNavigationProp<'Search'>;
  route: TRootStackRouteProp<'Search'>;
};

export const Search = ({ navigation, route }: TProps) => {
  const [search, setSearch] = useState('');
  const { top } = useSafeAreaInsets();
  const { t } = useTranslation();
  const { data: user } = useGetMe();
  const { filters = initialFilters, sort = '-redeemCount' } = route.params || {};
  // Passholders with only the supra-local card system always search across all card systems.
  const isOnlySupraLocal = user && hasOnlySupraLocalCardSystem(user);
  const {
    data: searchResults,
    isLoading: isSearchLoading,
    fetchNextPage,
  } = useGetRewards({
    enabled: search.length > 0,
    filters,
    freeText: search,
    sort,
  });
  const results = useMemo(() => searchResults?.pages?.flatMap(({ member }) => member) ?? [], [searchResults]);
  const debouncedSearch = useDebounce(search, 500);
  const noResultsMessage = t(
    filters.includeAllCardSystems || isOnlySupraLocal ? 'SHOP.SEARCH.NO_RESULTS' : 'SHOP.SEARCH.NO_RESULTS_REGION',
  );
  // Announce only the settled, empty search so typing does not repeat the message.
  const noResultsAnnouncement =
    search.length > 0 && search === debouncedSearch && !isSearchLoading && results.length === 0 ? noResultsMessage : null;
  useStatusAnnouncement(noResultsAnnouncement);

  const ref = useRef<FlashListRef<TReward>>(null);
  const searchInputRef = useRef<TextInputInstance>(null);

  const onClose = useCallback(() => {
    setSearch('');
    navigation.pop();
  }, [navigation]);

  const handleClearSearch = useCallback(() => {
    setSearch('');
    searchInputRef.current?.focus();
    setTimeout(() => focusAccessibilityElement(searchInputRef.current), 100);
  }, []);

  function onSearch(keyword: string) {
    Keyboard.dismiss();
    setSearch(keyword);
  }

  function onSearchOutsideRegion() {
    ref.current?.scrollToOffset({ animated: false, offset: 0 });
    navigation.navigate('Search', { filters: { ...filters, includeAllCardSystems: true } });
  }

  const appliedFiltersAmount = useMemo(
    () =>
      Object.keys(filters).reduce((count, filterKey) => {
        if (filters[filterKey] === initialFilters[filterKey]) {
          return count;
        }
        if (!filters[filterKey]) return count;
        if (filterKey === 'categories') return count + filters[filterKey].length;
        return count + 1;
      }, 0),
    [filters],
  );

  return (
    <SafeAreaView edges={['left', 'right']} isScrollable={false} keyboardShouldPersistTaps="handled" stickyHeaderIndices={[1]}>
      <Styled.ViewContainer behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <EnlargedHeader height={30} />
        <Styled.SearchContainer paddingTop={top}>
          <Styled.SearchInput
            accessibilityLabel={t('SHOP.SEARCH.LABEL', { placeholder: t('SHOP.SEARCH.PLACEHOLDER') })}
            autoFocus
            numberOfLines={1}
            onChangeText={setSearch}
            placeholder={t('SHOP.SEARCH.PLACEHOLDER')}
            ref={searchInputRef}
            returnKeyType="search"
            value={search}
          />
          <Styled.BackIcon
            accessibilityLabel={t('NAVIGATION.BACK')}
            borderless
            color="primary.700"
            name="ChevronLeft"
            onPress={onClose}
            size={24}
          />
          {search.length > 0 && (
            <Styled.ResetIcon
              accessibilityLabel={t('NAVIGATION.CLEAR_SEARCH')}
              borderless
              color="primary.700"
              name="Close"
              onPress={handleClearSearch}
              size={14}
            />
          )}
        </Styled.SearchContainer>

        <Styled.SearchResultsContainer>
          {search.length > 0 ? (
            isSearchLoading ? (
              <RewardsSectionLoader showHeader={false} skeletonKey="rewards-search" />
            ) : (
              <FlashList
                ItemSeparatorComponent={() => <Styled.RewardSeparator />}
                ListEmptyComponent={
                  <Styled.NoContentText align="center" size="small">
                    {noResultsMessage}
                  </Styled.NoContentText>
                }
                ListFooterComponent={
                  !filters.includeAllCardSystems &&
                  !isOnlySupraLocal && (
                    <RegionNotification
                      filters={filters}
                      onPress={onSearchOutsideRegion}
                      search={search}
                      searchAmount={searchResults?.pages?.[0]?.totalItems}
                    />
                  )
                }
                ListHeaderComponent={
                  <Styled.SearchFilters>
                    <PillButton
                      amount={appliedFiltersAmount + (sort !== '-redeemCount' ? 1 : 0)}
                      icon="Filter"
                      label={t('SHOP.SEARCH.FILTERS.CTA')}
                      onPress={() => navigation.push('SearchFilters', { filters, sort })}
                    />
                  </Styled.SearchFilters>
                }
                data={results}
                keyExtractor={item => item.id}
                keyboardShouldPersistTaps="handled"
                onEndReached={!isSearchLoading ? fetchNextPage : null}
                onEndReachedThreshold={0.1}
                ref={ref}
                renderItem={({ item }) => <Reward mode="list" reward={item} />}
              />
            )
          ) : (
            <>
              <Styled.PopularItem
                accessibilityRole="button"
                key={`search-${user.address.city}`}
                onPress={() => onSearch(user.address.city)}
              >
                <Styled.PopularItemIcon name="Popular" size={20} />
                <Typography color="primary.800">{user.address.city}</Typography>
              </Styled.PopularItem>
              <Styled.Separator key={`separator-${user.address.city}`} />
              {SEARCH_TERMS.map(({ keyword, label }) => (
                <React.Fragment key={`search-${keyword}`}>
                  <Styled.PopularItem accessibilityRole="button" onPress={() => onSearch(keyword)}>
                    <Styled.PopularItemIcon name="Popular" size={20} />
                    <Typography color="primary.800">{t(label)}</Typography>
                  </Styled.PopularItem>
                  <Styled.Separator key={`separator-${keyword}`} />
                </React.Fragment>
              ))}
            </>
          )}
        </Styled.SearchResultsContainer>
      </Styled.ViewContainer>
    </SafeAreaView>
  );
};
